// Everything that a person may do with a patient. The owner has all rights. A
// caregiver gets the ones that the owner chooses.
export const ALL_RIGHTS = [
  "prescription.read",
  "prescription.write",
  "prescription.confirm",
  "cabinet.read",
  "cabinet.write",
  "schedule.read",
  "schedule.write",
  "dose.read",
  "dose.record",
  "stock.read",
  "stock.write",
  "task.read",
  "task.write",
  "report.read",
  "report.write",
  "access.manage",
];

// Only the owner decides who gets access, so this right cannot be given away.
export const OWNER_ONLY_RIGHT = "access.manage";
