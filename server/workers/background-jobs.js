// The jobs that the server does by itself, next to answering requests:
//   C2  reminds the owner when a dose is due
//   C3  finds doses that nobody recorded, and asks the caregiver to check
//
// Set RUN_BACKGROUND_JOBS=false when these run as separate programs instead.
// Running both is safe too: each message can be claimed by only one of them.
import { createDoseWorker } from "../features/doses/reminders.js";
import { createMissedDoseWorker } from "../features/missed-doses/find-missed-doses.js";
import { keepWorking } from "./run-worker.js";

const PAUSE_MS = 10000;

// Returns a function that stops the jobs and waits until they are finished.
export function startBackgroundJobs({ db, telegram }) {
  let hasToStop = false;
  const workers = {
    reminders: createDoseWorker({ db, telegram }),
    "missed doses": createMissedDoseWorker({ db, telegram }),
  };
  const jobs = Object.entries(workers).map(([name, worker]) =>
    keepWorking(worker, {
      isStopped: () => hasToStop,
      pauseMs: PAUSE_MS,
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
