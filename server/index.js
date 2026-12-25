// Starts MediMate: reads the settings, connects to the database, opens the
// website and the API on one address, and starts the background jobs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { db } from "./core/database.js";
import { createTelegram } from "./core/telegram.js";
import { createHttpApp } from "./http-app.js";
import { requireTransactions, runtimeConfig } from "./runtime-config.js";
import { installStep10Notes } from "./step10-notes.js";
import { startBackgroundJobs } from "./workers/background-jobs.js";

const STOP_WITHIN_MS = 10000;
const folder = path.dirname(fileURLToPath(import.meta.url));

// --- Settings ----------------------------------------------------------------

// Uses the first .env file that exists, unless the settings are already given.
if (!process.env.MONGODB_URI) {
  const settingsFile = [
    path.join(folder, ".env"),
    path.join(folder, "..", ".env"),
  ].find((file) => fs.existsSync(file));
  if (settingsFile) process.loadEnvFile(settingsFile);
}

// The AI key for B4 Ask has its own private file, which Git ignores.
const groqFile = path.join(folder, ".env.groq.local");
if (fs.existsSync(groqFile)) process.loadEnvFile(groqFile);

let config;
try {
  config = runtimeConfig();
} catch (error) {
  console.error("[Configuration] " + error.message);
  process.exit(1);
}

// --- Website and API ---------------------------------------------------------

async function isDatabaseReady() {
  if (mongoose.connection.readyState !== 1) return false;
  await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 1500 });
  return true;
}

const telegram = createTelegram();
const { app, finish } = createHttpApp({
  db,
  config,
  readiness: isDatabaseReady,
  services: { telegram },
});
if (!config.production) installStep10Notes(app);

// --- Start -------------------------------------------------------------------

try {
  finish();
  await mongoose.connect(config.mongoUri, {
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 20,
  });
  if (config.production) await requireTransactions(mongoose.connection);
  await db.init();
  console.log("[MongoDB] Connected; API indexes ready.");

  const server = app.listen(config.port, config.host);
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const website = config.serveClient ? "served" : "disabled";
  console.log(
    `[Express] Listening on ${config.host}:${config.port}; Vite client ${website}.`,
  );

  let stopJobs = async () => {};
  if (process.env.RUN_BACKGROUND_JOBS !== "false") {
    stopJobs = startBackgroundJobs({ db, telegram });
    console.log("[Background] Reminders and missed doses are running.");
    const telegramJob = telegram.enabled ? "running" : "off, no bot is set up";
    console.log(`[Background] Telegram linking and messages: ${telegramJob}.`);
  }
  stopOnRequest(server, stopJobs);
} catch {
  console.error(
    "[Startup] Unavailable. Check configuration, compiled client, transaction-capable database and port.",
  );
  await mongoose.disconnect();
  process.exit(1);
}

// Ctrl+C first finishes the work in progress, and then closes the database.
function stopOnRequest(server, stopJobs) {
  let isStopping = false;
  function stop() {
    if (isStopping) return;
    isStopping = true;
    const tooLate = setTimeout(() => {
      server.closeAllConnections();
      process.exit(1);
    }, STOP_WITHIN_MS);
    tooLate.unref();

    server.close(async () => {
      await stopJobs();
      await mongoose.disconnect();
      process.exit(0);
    });
    server.closeIdleConnections();
  }
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
