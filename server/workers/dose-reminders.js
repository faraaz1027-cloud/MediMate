// C2 as its own program: npm run dose-worker -w server
import { db } from "../core/database.js";
import { createTelegram } from "../core/telegram.js";
import { createDoseWorker } from "../features/doses/reminders.js";
import { runAsProgram } from "./run-worker.js";

const telegram = createTelegram();

await runAsProgram({
  name: "dose reminder",
  startText: telegram.enabled
    ? "Dose reminders started. A sent message does not prove that anyone read it."
    : "Telegram is not set up. Due reminders are saved as not sent.",
  worker: createDoseWorker({ db, telegram }),
  telegram,
});
