process.env.NODE_ENV = "test";
process.env.PORT = process.env.E2E_PORT || "3006";
process.env.JWT_SECRET =
  process.env.JWT_SECRET || "photosocial-e2e-secret-32-characters";
process.env.IMAGEKIT_PRIVATE_KEY = "e2e-imagekit-key";
process.env.IMAGEKIT_MOCK = "1";
process.env.MODERATION_TOKEN = "demo-moderator-key";
process.env.CORS_ORIGINS = "http://localhost:5173";
process.env.MONGOMS_STARTUP_TIMEOUT = "180000";

const http = require("node:http");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { MongoMemoryServer } = require("mongodb-memory-server");

const run = async () => {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri("photosocial_e2e"));

  const userModel = require("../models/user.model");
  const postModel = require("../models/post.model");
  const followModel = require("../models/follow.model");
  const app = require("../src/app");

  const password = await bcrypt.hash("DemoPhotoSocial2026!", 10);
  const demo = await userModel.create({
    username: "demo_photo",
    email: "demo@photosocial.local",
    password,
    name: "Demo Photographer",
    bio: "Shared demo account",
  });
  const author = await userModel.create({
    username: "e2e_author",
    email: "author@photosocial.local",
    password,
    name: "E2E Author",
    bio: "Seed account",
  });

  await postModel.create({
    caption: "A quiet morning by the water",
    image_url: "https://ik.mock.local/seed-quiet.jpg",
    user: author._id,
  });
  await postModel.create({
    caption: "Demo desk first frame",
    image_url: "https://ik.mock.local/seed-demo.jpg",
    user: demo._id,
  });
  await followModel.create({
    follower: demo.username,
    followee: author.username,
    status: "approved",
  });

  const server = http.createServer(app);
  const port = Number(process.env.PORT);
  server.listen(port, () => {
    console.log(`E2E PhotoSocial API listening on http://localhost:${port}`);
  });

  const shutdown = async () => {
    server.close();
    await mongoose.disconnect().catch(() => undefined);
    await mongod.stop().catch(() => undefined);
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown());
  process.on("SIGINT", () => void shutdown());
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
