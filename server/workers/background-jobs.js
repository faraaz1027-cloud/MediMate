// The jobs that the server does by itself, next to answering requests:
//   C2  reminds the owner when a dose is due
//   C3  finds doses that nobody recorded, and asks the caregiver to check
//   C1  connects people who press Start in the Telegram bot, and sends the
//       messages about tasks. Only when Telegram is set up.
//
// Set RUN_BACKGROUND_JOBS=false when these run as separate programs instead.
// Running both never sends a message twice, because only one of them can claim
// it. But Telegram lets only one program per bot ask who pressed Start, so do
// not run the task message program next to a server that uses the same bot.
import { createDoseWorker } from "../features/doses/reminders.js";
import { createMissedDoseWorker } from "../features/missed-doses/find-missed-doses.js";
import { createTaskWorker } from "../features/tasks/messages.js";
import { keepWorking } from "./run-worker.js";

const PAUSE_MS = 10000;
// Someone who pressed Start is looking at the page, so do not let them wait.
const TASK_PAUSE_MS = 1000;

// Returns a function that stops the jobs and waits until they are finished.
export function startBackgroundJobs({ db, telegram }) {
  let hasToStop = false;
  const workers = [
    ["reminders", createDoseWorker({ db, telegram }), PAUSE_MS],
    ["missed doses", createMissedDoseWorker({ db, telegram }), PAUSE_MS],
  ];
  if (telegram.enabled) {
    const { pollOnce, deliverOne } = createTaskWorker({ db, telegram });
    const worker = { queueDue: pollOnce, deliverOne };
    workers.push(["task messages", worker, TASK_PAUSE_MS]);
  }
  const jobs = workers.map(([name, worker, pauseMs]) =>
    keepWorking(worker, {
      isStopped: () => hasToStop,
      pauseMs,
      onError: (error) => {
        console.error(`[Background] ${name}: ${error.message}`);
      },
    }),
  );
  return async function stopBackgroundJobs() {
    hasToStop = true;
    await Promise.all(jobs);
  };
}
