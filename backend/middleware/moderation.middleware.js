const crypto = require("node:crypto");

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

/**
 * The moderation queue is a demo-gated operator surface. It is deliberately
 * separate from the user cookie so a leaked user session cannot resolve
 * reports. Configure MODERATION_TOKEN in production.
 */
const requireModerator = (req, res, next) => {
    const expected = readExpectedToken();

    if (!expected) {
        return res.status(503).json({
            message: "Moderation is not configured on this deployment.",
        });
    }

    const provided = req.get("x-moderation-token");
    if (!provided || !constantTimeEqual(provided, expected)) {
        return res.status(401).json({
            message: "Moderation token required.",
        });
    }

    req.moderator = "operator";
    return next();
};

module.exports = { requireModerator, DEMO_MODERATION_TOKEN };
