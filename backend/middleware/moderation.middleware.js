const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const userModel = require("../models/user.model");

const DEMO_MODERATION_TOKEN = "demo-moderator-key";

const readExpectedToken = () => {
    if (process.env.MODERATION_TOKEN) return process.env.MODERATION_TOKEN;
    if (process.env.NODE_ENV === "production") return "";
    return DEMO_MODERATION_TOKEN;
};

const constantTimeEqual = (left, right) => {
    const leftBuffer = Buffer.from(String(left));
    const rightBuffer = Buffer.from(String(right));
    if (leftBuffer.length !== rightBuffer.length) return false;
    return crypto.timingSafeEqual(leftBuffer, rightBuffer);
};

const moderatorFromSession = async (req) => {
    const token = req.cookies?.token;
    if (!token) return null;

    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        return null;
    }

    const user = await userModel
        .findById(decoded.id)
        .select("username role suspended tokenVersion")
        .lean();

    if (!user || user.suspended) return null;
    if ((user.tokenVersion ?? 0) !== decoded.tokenVersion) return null;
    if (!["moderator", "admin"].includes(user.role)) return null;

    return { name: user.username, role: user.role };
};

/**
 * The moderation queue accepts either the operator token (demo) or a signed-in
 * user whose stored role is moderator/admin. A leaked normal user session
 * cannot resolve reports.
 */
const requireModerator = async (req, res, next) => {
    const expected = readExpectedToken();
    const provided = req.get("x-moderation-token");

    if (expected && provided && constantTimeEqual(provided, expected)) {
        req.moderator = "operator";
        req.moderatorRole = "admin";
        return next();
    }

    const sessionModerator = await moderatorFromSession(req).catch(() => null);
    if (sessionModerator) {
        req.moderator = sessionModerator.name;
        req.moderatorRole = sessionModerator.role;
        return next();
    }

    if (!expected && !sessionModerator) {
        return res.status(503).json({
            message: "Moderation is not configured on this deployment.",
        });
    }

    return res.status(401).json({
        message: "Moderator access required.",
    });
};

module.exports = { requireModerator, DEMO_MODERATION_TOKEN };
