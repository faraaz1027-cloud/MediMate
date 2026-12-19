// C3 as its own program: npm run followup-worker -w server
import { db } from "../core/database.js";
import { createTelegram } from "../core/telegram.js";
import { createMissedDoseWorker } from "../features/missed-doses/find-missed-doses.js";
import { runAsProgram } from "./run-worker.js";

const telegram = createTelegram();

await runAsProgram({
  name: "missed dose",
  startText: telegram.enabled
    ? "Missed doses started. A sent message does not prove that anyone read it."
    : "Telegram is not set up. Missed doses and tasks are saved without a message.",
  worker: createMissedDoseWorker({ db, telegram }),
  telegram,
});
