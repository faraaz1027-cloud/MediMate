// The server reminds people and finds missed doses by itself. These tests check
// the loop behind that, without a database and without Telegram.
import assert from "node:assert/strict";
import test from "node:test";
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
