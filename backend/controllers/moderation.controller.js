const mongoose = require("mongoose");
const reportModel = require("../models/report.model");
const postModel = require("../models/post.model");
const commentModel = require("../models/comment.model");
const userModel = require("../models/user.model");
const { clearFeedCache } = require("../utils/feedCache");

const parseLimit = (value, fallback = 20, max = 50) => {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return fallback;
    return Math.min(Math.max(Math.floor(numeric), 1), max);
};

const shapeReport = (report, target) => ({
    id: String(report._id),
    reporter: report.reporter,
    targetType: report.targetType,
    targetId: report.targetId,
    reason: report.reason,
    status: report.status || "open",
    resolutionNote: report.resolutionNote || "",
    resolvedBy: report.resolvedBy || "",
    resolvedAt: report.resolvedAt || null,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    target: target || null,
});

const loadTargets = async (reports) => {
    const byType = { post: [], comment: [], user: [] };

    reports.forEach((report) => {
        if (byType[report.targetType] && mongoose.isValidObjectId(report.targetId)) {
            byType[report.targetType].push(report.targetId);
        }
    });

    const [posts, comments, users] = await Promise.all([
        byType.post.length
            ? postModel
                  .find({ _id: { $in: byType.post } })
                  .select("caption image_url user hidden")
                  .lean()
            : [],
        byType.comment.length
            ? commentModel
                  .find({ _id: { $in: byType.comment } })
                  .select("text user post hidden")
                  .lean()
            : [],
        byType.user.length
            ? userModel
                  .find({ _id: { $in: byType.user } })
                  .select("username name profile_image role suspended suspendedReason appealStatus")
                  .lean()
            : [],
    ]);

    return {
        post: new Map(posts.map((post) => [String(post._id), post])),
        comment: new Map(comments.map((comment) => [String(comment._id), comment])),
        user: new Map(users.map((user) => [String(user._id), user])),
    };
};

const listReportsController = async (req, res) => {
    const limit = parseLimit(req.query.limit, 20, 50);
    const status = ["open", "resolved", "dismissed"].includes(req.query.status)
        ? req.query.status
        : "open";
    const targetType = ["post", "comment", "user"].includes(req.query.targetType)
        ? req.query.targetType
        : null;

    const query = {
        status: status === "open" ? { $in: ["open", null] } : status,
    };
    if (targetType) query.targetType = targetType;

    const rows = await reportModel
        .find(query)
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit + 1)
        .lean();

    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const targets = await loadTargets(page);

    return res.json({
        reports: page.map((report) =>
            shapeReport(report, targets[report.targetType]?.get(report.targetId) || null)
        ),
        nextCursor:
            hasMore && page.length > 0
                ? String(page[page.length - 1]._id)
                : null,
    });
};

const getReportStatsController = async (_req, res) => {
    const [byStatus, byType] = await Promise.all([
        reportModel.aggregate([
            { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        reportModel.aggregate([
            { $match: { status: { $in: ["open", null] } } },
            { $group: { _id: "$targetType", count: { $sum: 1 } } },
        ]),
    ]);

    return res.json({
        status: Object.fromEntries(
            byStatus.map((row) => [row._id || "open", row.count])
        ),
        openByType: Object.fromEntries(
            byType.map((row) => [row._id, row.count])
        ),
    });
};

const resolveReportController = async (req, res) => {
    const { reportId } = req.params;
    const action = req.body?.action;
    const note =
        typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 500) : "";

    if (!mongoose.isValidObjectId(reportId)) {
        return res.status(400).json({ message: "Invalid report id." });
    }

    if (!["hide", "restore", "dismiss", "suspend", "reinstate"].includes(action)) {
        return res.status(400).json({
            message: "Action must be hide, restore, dismiss, suspend, or reinstate.",
        });
    }

    if ((action === "hide" || action === "suspend") && note.length < 3) {
        return res.status(400).json({
            message: "A short moderation note is required when hiding or suspending.",
        });
    }

    const report = await reportModel.findById(reportId);
    if (!report) return res.status(404).json({ message: "Report not found." });

    if (action === "suspend" || action === "reinstate") {
        if (report.targetType !== "user" || !mongoose.isValidObjectId(report.targetId)) {
            return res.status(400).json({ message: "This action only applies to a user report." });
        }

        const target = await userModel.findById(report.targetId);
        if (!target) return res.status(404).json({ message: "Report target no longer exists." });

        if (action === "suspend") {
            target.suspended = true;
            target.suspendedReason = note;
            target.suspendedAt = new Date();
            target.suspensionSource = "manual";
            target.appealStatus = "none";
            target.tokenVersion = (target.tokenVersion ?? 0) + 1;
        } else {
            target.suspended = false;
            target.suspendedReason = "";
            target.suspendedAt = null;
            target.suspensionSource = "";
            target.appealStatus = "accepted";
            target.appealResolvedAt = new Date();
            target.appealResolutionNote = note;
        }
        await target.save();
        report.status = "resolved";
    } else if (action === "hide") {
        if (report.targetType === "user") {
            return res.status(400).json({
                message: "Use suspend for a user report.",
            });
        }

        if (!mongoose.isValidObjectId(report.targetId)) {
            return res.status(400).json({ message: "Invalid report target." });
        }

        const target =
            report.targetType === "post"
                ? await postModel.findById(report.targetId)
                : await commentModel.findById(report.targetId);

        if (!target) {
            return res.status(404).json({ message: "Report target no longer exists." });
        }

        target.hidden = true;
        await target.save();

        if (report.targetType === "comment") {
            const visibleCount = await commentModel.countDocuments({
                post: target.post,
                hidden: { $ne: true },
            });
            await postModel.updateOne(
                { _id: target.post },
                { $set: { commentsCount: visibleCount } }
            );
        }

        clearFeedCache();
        report.status = "resolved";
    } else if (action === "restore") {
        if (report.targetType !== "user" && mongoose.isValidObjectId(report.targetId)) {
            const target =
                report.targetType === "post"
                    ? await postModel.findById(report.targetId)
                    : await commentModel.findById(report.targetId);
            if (target) {
                target.hidden = false;
                await target.save();

                if (report.targetType === "comment") {
                    const visibleCount = await commentModel.countDocuments({
                        post: target.post,
                        hidden: { $ne: true },
                    });
                    await postModel.updateOne(
                        { _id: target.post },
                        { $set: { commentsCount: visibleCount } }
                    );
                }
            }
        }
        clearFeedCache();
        report.status = "resolved";
    } else {
        report.status = "dismissed";
    }

    report.resolutionNote = note;
    report.resolvedBy = req.moderator || "operator";
    report.resolvedAt = new Date();
    await report.save();

    const targets = await loadTargets([report.toObject()]);

    return res.json({
        message:
            action === "hide"
                ? "Target hidden and report resolved."
                : action === "restore"
                  ? "Target restored and report resolved."
                  : action === "suspend"
                    ? "Account suspended and report resolved."
                    : action === "reinstate"
                      ? "Account reinstated and report resolved."
                      : "Report dismissed.",
        report: shapeReport(
            report.toObject(),
            targets[report.targetType]?.get(report.targetId) || null
        ),
    });
};

const shapeModerationUser = (user) => ({
    username: user.username,
    name: user.name || "",
    role: user.role || "user",
    profileImage: user.profile_image,
    suspended: Boolean(user.suspended),
    suspendedReason: user.suspendedReason || "",
    suspendedAt: user.suspendedAt || null,
    suspensionSource: user.suspensionSource || "",
    appealStatus: user.appealStatus || "none",
    appealReason: user.appealReason || "",
    appealSubmittedAt: user.appealSubmittedAt || null,
    appealResolvedAt: user.appealResolvedAt || null,
    appealResolutionNote: user.appealResolutionNote || "",
});

const suspendUserController = async (req, res) => {
    const username = typeof req.params.username === "string" ? req.params.username.trim() : "";
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (!username) return res.status(400).json({ message: "Username is required." });
    if (reason.length < 3 || reason.length > 500) {
        return res.status(400).json({ message: "A suspension reason of 3 to 500 characters is required." });
    }

    const user = await userModel.findOne({ username });
    if (!user) return res.status(404).json({ message: "User not found." });
    if (user.role === "admin") {
        return res.status(403).json({ message: "An admin account cannot be suspended from this surface." });
    }
    if (user.suspended) {
        return res.status(409).json({ message: "This account is already suspended.", user: shapeModerationUser(user) });
    }

    user.suspended = true;
    user.suspendedReason = reason;
    user.suspendedAt = new Date();
    user.suspensionSource = "manual";
    user.appealStatus = "none";
    user.appealReason = "";
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    return res.json({ message: "Account suspended.", user: shapeModerationUser(user) });
};

const reinstateUserController = async (req, res) => {
    const username = typeof req.params.username === "string" ? req.params.username.trim() : "";
    if (!username) return res.status(400).json({ message: "Username is required." });

    const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 500) : "";
    const user = await userModel.findOne({ username });
    if (!user) return res.status(404).json({ message: "User not found." });
    if (!user.suspended) return res.status(409).json({ message: "This account is not suspended." });

    user.suspended = false;
    user.suspendedReason = "";
    user.suspendedAt = null;
    user.suspensionSource = "";
    user.appealStatus = "accepted";
    user.appealResolvedAt = new Date();
    user.appealResolutionNote = note;
    await user.save();

    return res.json({ message: "Account reinstated.", user: shapeModerationUser(user) });
};

const listAppealsController = async (req, res) => {
    const limit = parseLimit(req.query.limit, 20, 50);
    const users = await userModel
        .find({ suspended: true, appealStatus: "pending" })
        .sort({ appealSubmittedAt: 1, _id: 1 })
        .limit(limit)
        .lean();

    return res.json({ appeals: users.map(shapeModerationUser) });
};

const resolveAppealController = async (req, res) => {
    const username = typeof req.params.username === "string" ? req.params.username.trim() : "";
    const action = req.body?.action;
    const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 500) : "";

    if (!username) return res.status(400).json({ message: "Username is required." });
    if (!["accept", "reject"].includes(action)) {
        return res.status(400).json({ message: "Appeal action must be accept or reject." });
    }
    if (action === "reject" && note.length < 3) {
        return res.status(400).json({ message: "Add a short note when rejecting an appeal." });
    }

    const user = await userModel.findOne({ username });
    if (!user) return res.status(404).json({ message: "User not found." });
    if (user.appealStatus !== "pending") {
        return res.status(409).json({ message: "There is no pending appeal for this account." });
    }

    if (action === "accept") {
        user.suspended = false;
        user.suspendedReason = "";
        user.suspendedAt = null;
        user.suspensionSource = "";
        user.appealStatus = "accepted";
    } else {
        user.appealStatus = "rejected";
    }
    user.appealResolvedAt = new Date();
    user.appealResolutionNote = note;
    await user.save();

    return res.json({
        message: action === "accept" ? "Appeal accepted; account reinstated." : "Appeal rejected.",
        user: shapeModerationUser(user),
    });
};

module.exports = {
    listReportsController,
    getReportStatsController,
    resolveReportController,
    suspendUserController,
    reinstateUserController,
    listAppealsController,
    resolveAppealController,
};
