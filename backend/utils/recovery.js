const crypto = require("crypto");

const DEFAULT_RESET_TTL_MINUTES = 30;

const resetTtlMinutes = () => {
    const value = Number(process.env.RESET_TOKEN_TTL_MINUTES);
    return Number.isFinite(value) && value >= 5 ? value : DEFAULT_RESET_TTL_MINUTES;
};

const normalizeEmail = (value) =>
    typeof value === "string" ? value.trim().toLowerCase() : "";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Email addresses are matched case-insensitively so an account created before
 * normalization can still recover, without adding a migration.
 */
const emailLookup = (email) => ({
    email: {
        $regex: `^${escapeRegex(normalizeEmail(email))}$`,
        $options: "i",
    },
});

const newResetToken = () => crypto.randomBytes(32).toString("hex");

const hashResetToken = (token) =>
    crypto.createHash("sha256").update(String(token)).digest("hex");

const resetTokenExpiresAt = () =>
    new Date(Date.now() + resetTtlMinutes() * 60 * 1000);

module.exports = {
    emailLookup,
    hashResetToken,
    newResetToken,
    normalizeEmail,
    resetTokenExpiresAt,
    resetTtlMinutes,
};
