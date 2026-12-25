// C1 as its own program: npm run worker -w server
// The server does this itself, so this is only for RUN_BACKGROUND_JOBS=false.
//
// It asks Telegram who pressed Start in the bot, so that people can connect
// their account, and it sends the messages about tasks. Telegram allows only one
// program per bot to ask this, so never run it twice.
import { db } from "../core/database.js";
import { createTelegram } from "../core/telegram.js";
import { createTaskWorker } from "../features/tasks/messages.js";
import { runAsProgram } from "./run-worker.js";

const telegram = createTelegram();

if (telegram.enabled) {
  const worker = createTaskWorker({ db, telegram });
  await runAsProgram({
    name: "task message",
    startText: "Task messages started. Run only one of these for each bot.",
    worker: { queueDue: worker.pollOnce, deliverOne: worker.deliverOne },
    telegram,
  });
} else {
  console.error(
    "Telegram is not set up. Set TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME first.",
  );
  process.exitCode = 1;
}
