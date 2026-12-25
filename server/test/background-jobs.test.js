// The server reminds people and finds missed doses by itself. These tests check
// the loop behind that, without a database and without Telegram. The last tests
// use the test database and a pretend Telegram.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import { db } from "../core/database.js";
import { startBackgroundJobs } from "../workers/background-jobs.js";
import { keepWorking, workOnce } from "../workers/run-worker.js";

const neverStopped = () => false;

test("one round finds the new work first and then sends every waiting message", async () => {
  const steps = [];
  let waiting = 0;
  const worker = {
    async queueDue() {
      steps.push("find");
      waiting = 2;
      return 2;
    },
    async deliverOne() {
      if (waiting === 0) return false;
      waiting -= 1;
      steps.push("send");
      return true;
    },
  };
  const result = await workOnce(worker, neverStopped);
  assert.deepEqual(steps, ["find", "send", "send"]);
  assert.deepEqual(result, { queued: 2, processed: 2 });
});

test("a problem in one round is reported and does not stop the next round", async () => {
  const problems = [];
  let rounds = 0;
  const worker = {
    async queueDue() {
      rounds += 1;
      if (rounds === 1) throw new Error("The database is away.");
      return 0;
    },
    deliverOne: async () => false,
  };
  await keepWorking(worker, {
    isStopped: () => rounds >= 2,
    pauseMs: 200,
    onError: (error) => problems.push(error.message),
  });
  assert.equal(rounds, 2);
  assert.deepEqual(problems, ["The database is away."]);
});

test("stopping the server ends a long pause quickly", async () => {
  let hasToStop = false;
  setTimeout(() => {
    hasToStop = true;
  }, 50);
  const start = Date.now();
  await keepWorking(
    { queueDue: async () => 0, deliverOne: async () => false },
    { isStopped: () => hasToStop, pauseMs: 60000, onError: assert.fail },
  );
  assert.ok(Date.now() - start < 3000);
});

async function openTestDatabase(t) {
  assert.ok(process.env.MONGODB_TEST_URI);
  await mongoose.connect(process.env.MONGODB_TEST_URI, {
    dbName: "jobs_" + randomUUID().replaceAll("-", ""),
    serverSelectionTimeoutMS: 5000,
  });
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await db.init();
}

test("the server itself notices who pressed Start in the bot", async (t) => {
  await openTestDatabase(t);
  const code = "a".repeat(64);
  const challenge = await db.insert("ChannelChallenge", {
    userId: new mongoose.Types.ObjectId(),
    tokenHash: createHash("sha256").update(code).digest("hex"),
    expiresAt: new Date(Date.now() + 60000),
    status: "pending",
  });
  const pressedStart = {
    update_id: 41,
    message: {
      from: { id: 777, is_bot: false },
      chat: { id: 777, type: "private" },
      text: "/start " + code,
    },
  };
  const offsets = [];
  const telegram = {
    enabled: true,
    async updates(offset) {
      offsets.push(offset);
      return offset <= 41 ? [pressedStart] : [];
    },
  };
  const stopJobs = startBackgroundJobs({ db, telegram });
  try {
    // The second question shows that the first answer was saved.
    const deadline = Date.now() + 10000;
    while (offsets.length < 2 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  } finally {
    await stopJobs();
  }
  assert.deepEqual(offsets.slice(0, 2), [0, 42]);
  const saved = await db.findOne("ChannelChallenge", { _id: challenge._id });
  assert.equal(saved.status, "proposed");
  assert.equal(saved.telegramUserId, "777");
});

test("without a bot the server never asks Telegram anything", async (t) => {
  await openTestDatabase(t);
  let questions = 0;
  const telegram = {
    enabled: false,
    async updates() {
      questions += 1;
      return [];
    },
  };
  const stopJobs = startBackgroundJobs({ db, telegram });
  await new Promise((resolve) => setTimeout(resolve, 300));
  await stopJobs();
  assert.equal(questions, 0);
});
