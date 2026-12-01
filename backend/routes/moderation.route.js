const express = require("express");
const { requireModerator } = require("../middleware/moderation.middleware");
const {
    listReportsController,
    getReportStatsController,
    resolveReportController,
} = require("../controllers/moderation.controller");

const moderationRouter = express.Router();

moderationRouter.use(requireModerator);

moderationRouter.get("/reports", listReportsController);
moderationRouter.get("/stats", getReportStatsController);
moderationRouter.patch("/reports/:reportId", resolveReportController);

module.exports = moderationRouter;
