const jwt = require("jsonwebtoken");
const blacklistModel = require("../models/blacklist.model");
const userModel = require("../models/user.model");

const readToken = (req) => req.cookies?.token;

const verifyToken = (token) => {
    try {
        return jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        return null;
    }
};

const identifyUser = async (req, res, next) => {
    const token = readToken(req);

    if (!token) {
        return res.status(401).json({
            message: "Unauthorised Access: No Token Provided",
        });
    }

    const decoded = verifyToken(token);

    if (!decoded) {
        return res.status(401).json({
            message: "Unauthorised Access: Invalid Token",
        });
    }

    try {
        const revoked = await blacklistModel.exists({ token });
        if (revoked) {
            return res.status(401).json({
                message: "Unauthorised Access: Session ended",
            });
        }

        const user = await userModel
            .findById(decoded.id)
            .select("tokenVersion role suspended suspendedReason appealStatus")
            .lean();

        if (
            !user ||
            (user.tokenVersion ?? 0) !== decoded.tokenVersion
        ) {
            return res.status(401).json({
                message: "Unauthorised Access: Session ended",
            });
        }

        if (user.suspended) {
            return res.status(403).json({
                code: "ACCOUNT_SUSPENDED",
                message: "This account is suspended. Submit an appeal from the sign-in page.",
                reason: user.suspendedReason || "",
                appealStatus: user.appealStatus || "none",
            });
        }

        req.user = {
            ...decoded,
            role: user.role || "user",
            suspended: false,
        };
        return next();
    } catch (error) {
        console.error("Session check failed:", error.message);
        return res.status(503).json({
            message: "Session check unavailable. Try again.",
        });
    }
};

/**
 * Public pages (a photographer's portfolio) should render for signed-out
 * visitors while still knowing who is viewing when a cookie is present.
 */
const identifyUserOptional = async (req, res, next) => {    const token = readToken(req);

    if (!token) {
        req.user = null;
        return next();
    }

    const decoded = verifyToken(token);

    if (!decoded) {
        req.user = null;
        return next();
    }

    try {
        const revoked = await blacklistModel.exists({ token });

        if (revoked) {
            req.user = null;
            return next();
        }

        const user = await userModel
            .findById(decoded.id)
            .select("tokenVersion")
            .lean();

        req.user =
            user && (user.tokenVersion ?? 0) === decoded.tokenVersion
                ? decoded
                : null;
    } catch {
        req.user = null;
    }

    return next();
};

/**
 * Read-only public routes only need to know who is asking so likes and follow
 * state render correctly. Skipping the session database checks removes two
 * queries from every Explore request.
 */
const identifyUserReadOnly = (req, res, next) => {
    const token = readToken(req);
    req.user = token ? verifyToken(token) : null;
    return next();
};

module.exports = identifyUser;
module.exports.identifyUser = identifyUser;
module.exports.identifyUserOptional = identifyUserOptional;
module.exports.identifyUserReadOnly = identifyUserReadOnly;
