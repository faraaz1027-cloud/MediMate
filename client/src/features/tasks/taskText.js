// The words for a task, its status and its history.
import { formatTime, formatWhen } from "../../shared/dates.js";
import { readMedicineName } from "../cabinet/medicineNames.js";
import { resultNames } from "../missed-doses/missedDoseText.js";

export const statuses = {
  open: { label: "Not accepted", tone: "warning" },
  accepted: { label: "Accepted", tone: "info" },
  completed: { label: "Done", tone: "good" },
  cancelled: { label: "Cancelled", tone: "info" },
};

// The app makes a task by itself for each missed dose, always with the same
// saved title. Here it becomes "Check Cetirizine, 10:00 PM".
export function getTaskTitle({ title, missedDose }) {
  if (!missedDose) return title;
  const medicine = readMedicineName(missedDose.medicineText).title;
  return `Check ${medicine}, ${formatTime(missedDose.dueAtUTC)}`;
}

// What happened to a task, after the name of the person who did it.
const eventWords = {
  created: "created this task",
  edited: "changed this task",
  accepted: "accepted this task",
  completed: "finished this task",
  reopened: "opened this task again",
  acknowledged: "saw this task",
  note: "added a note",
  note_edited: "changed a note",
  note_deleted: "deleted a note",
};

// One sentence for each thing that happened, such as
// "Test Patient created this task".
export function describeEvent(event) {
  if (event.eventType === "followup_resolved") {
    return `The missed dose was checked. ${resultNames[event.text] || ""}`;
  }
  // Without a name, the app did it by itself.
  const who = event.actorName || "MediMate";
  if (event.eventType === "assigned") {
    return `${who} gave this task to ${event.snapshot?.assigneeName}`;
  }
  return `${who} ${eventWords[event.eventType] || "changed this task"}`;
}

export function describeSeen(task) {
  if (!task.acknowledgedAt) {
    return `${task.assigneeName} has not seen this task yet`;
  }
  const { acknowledgedByName, acknowledgedAt } = task;
  return `${acknowledgedByName} saw this task ${formatWhen(acknowledgedAt)}`;
}
