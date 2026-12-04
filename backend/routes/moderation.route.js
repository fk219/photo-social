const express = require("express");
const { requireModerator } = require("../middleware/moderation.middleware");
const {
    listReportsController,
    getReportStatsController,
    resolveReportController,
    suspendUserController,
    reinstateUserController,
    listAppealsController,
    resolveAppealController,
} = require("../controllers/moderation.controller");

const moderationRouter = express.Router();

moderationRouter.use(requireModerator);

moderationRouter.get("/reports", listReportsController);
moderationRouter.get("/stats", getReportStatsController);
moderationRouter.get("/appeals", listAppealsController);
moderationRouter.patch("/appeals/:username", resolveAppealController);
moderationRouter.patch("/users/:username/suspend", suspendUserController);
moderationRouter.patch("/users/:username/reinstate", reinstateUserController);
moderationRouter.patch("/reports/:reportId", resolveReportController);

module.exports = moderationRouter;
