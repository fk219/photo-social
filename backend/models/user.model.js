const mongoose = require("mongoose");

const DEFAULT_PROFILE_IMAGE = "https://ik.imagekit.io/fk219/default_profile.png";

const userSchema = new mongoose.Schema(
    {
        username: {
            type: String,
            unique: [true, "Username Already Exists"],
            required: [true, "Username is Required"],
        },
        email: {
            type: String,
            unique: [true, "Duplicate Email Found!"],
            required: [true, "Email is Required"],
        },
        password: {
            type: String,
            required: [true, "Password is Required"],
            select: false,
        },
        name: {
            type: String,
            default: "",
            trim: true,
            maxlength: [60, "Name cannot be longer than 60 characters"],
        },
        bio: {
            type: String,
            default: "",
            maxlength: [160, "Bio cannot be longer than 160 characters"],
        },
        profile_image: {
            type: String,
            default: DEFAULT_PROFILE_IMAGE,
        },
        tokenVersion: {
            type: Number,
            default: 0,
        },
        resetTokenHash: {
            type: String,
            select: false,
        },
        resetTokenExpiresAt: {
            type: Date,
            select: false,
        },
        resetRequestedAt: {
            type: Date,
            select: false,
        },
        role: {
            type: String,
            enum: ["user", "moderator", "admin"],
            default: "user",
            index: true,
        },
        suspended: {
            type: Boolean,
            default: false,
            index: true,
        },
        suspendedReason: {
            type: String,
            default: "",
            maxlength: 500,
        },
        suspendedAt: {
            type: Date,
            default: null,
        },
        suspensionSource: {
            type: String,
            enum: ["manual", "automated", ""],
            default: "",
        },
        appealStatus: {
            type: String,
            enum: ["none", "pending", "accepted", "rejected"],
            default: "none",
            index: true,
        },
        appealReason: {
            type: String,
            default: "",
            maxlength: 1000,
        },
        appealSubmittedAt: {
            type: Date,
            default: null,
        },
        appealResolvedAt: {
            type: Date,
            default: null,
        },
        appealResolutionNote: {
            type: String,
            default: "",
            maxlength: 500,
        },
    },
    { timestamps: true }
);

userSchema.index(
    { resetTokenHash: 1 },
    { sparse: true, name: "password_reset_token" }
);

const userModel = mongoose.model("users", userSchema);

module.exports = userModel;
module.exports.DEFAULT_PROFILE_IMAGE = DEFAULT_PROFILE_IMAGE;
