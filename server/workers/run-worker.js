// Runs a job in the background, again and again. A worker has two functions:
//   queueDue    finds new work and saves it, such as a reminder that is due
//   deliverOne  sends one message, and returns false when none is waiting
//
// The server runs the jobs itself (see background-jobs.js). Each one can also
// run as its own program, which is what runAsProgram is for.
import mongoose from "mongoose";
import { db } from "../core/database.js";
import { requireTransactions } from "../runtime-config.js";

const MESSAGES_PER_ROUND = 20;
// Telegram allows about one message a second in one chat.
const PAUSE_BETWEEN_MESSAGES_MS = 1100;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Does everything that has to be done now, once.
export async function workOnce(worker, isStopped = () => false) {
  const queued = await worker.queueDue();
  let processed = 0;
  while (processed < MESSAGES_PER_ROUND && !isStopped()) {
    if (!(await worker.deliverOne())) break;
    processed += 1;
    await wait(PAUSE_BETWEEN_MESSAGES_MS);
  }
  return { queued, processed };
}

// Works until isStopped() is true. A problem in one round never stops the next:
// everything is saved in the database, so the work is still there.
export async function keepWorking(worker, { isStopped, pauseMs, onError }) {
  while (!isStopped()) {
    try {
      await workOnce(worker, isStopped);
    } catch (error) {
      onError(error);
    }
    // Short naps, so that stopping the program never takes long.
    for (let slept = 0; slept < pauseMs && !isStopped(); slept += 200) {
      await wait(200);
    }
  }
}

// Starts one worker as its own program. With "--once" it does one round and
// stops, which is handy for a demonstration.
export async function runAsProgram({ name, startText, worker, telegram }) {
  if (!process.env.MONGODB_URI) {
    console.error(`Set MONGODB_URI before running the ${name} worker.`);
    process.exitCode = 1;
    return;
  }
  let hasToStop = false;
  const stop = () => {
    hasToStop = true;
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  const reportProblem = () => {
    console.error(`The ${name} worker had a problem. Saved work is not lost.`);
  };

  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    if (process.env.NODE_ENV === "production") {
      await requireTransactions(mongoose.connection);
    }
    await db.init();
    console.log(startText);

    if (process.argv.includes("--once")) {
      const result = await workOnce(worker, () => hasToStop);
      const telegramConfigured = telegram.enabled;
      console.log(JSON.stringify({ ...result, telegramConfigured }));
    } else {
      await keepWorking(worker, {
        isStopped: () => hasToStop,
        pauseMs: 1000,
        onError: reportProblem,
      });
    }
  } catch {
    reportProblem();
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
