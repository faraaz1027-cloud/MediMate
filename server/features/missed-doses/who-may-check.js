// C3: who may check on missed doses, and whether a check is still needed.
// Owner: Sahir.

// Checking needs all four: see the dose, record it, see the task and change it.
export const CHECK_RIGHTS = [
  "dose.read",
  "dose.record",
  "task.read",
  "task.write",
];

export async function mayCheckMissedDoses(db, patientId, userId, dbSession) {
  const grant = await db.findOne(
    "AccessGrant",
    { patientId, userId, revokedAt: null },
    dbSession,
  );
  const rights = grant?.permissions || [];
  return CHECK_RIGHTS.every((right) => rights.includes(right));
}

// Is the missed dose of this automatic task still waiting for someone? Other
// tasks have no missed dose, so for those the answer is yes.
export async function isMissedDoseOpen(db, task, dbSession) {
  if (!task.followupId) return true;
  const { patientId } = task;

  const missedDose = await db.findOne(
    "DoseFollowup",
    { _id: task.followupId, patientId },
    dbSession,
  );
  const isWaiting =
    missedDose?.status === "overdue-unconfirmed" &&
    String(missedDose.caregiverUserId) === String(task.assigneeUserId);
  if (!isWaiting) return false;

  const { caregiverUserId, occurrenceId } = missedDose;
  const settings = await db.findOne(
    "FollowupSettings",
    { patientId, enabled: true, caregiverUserId },
    dbSession,
  );
  const dose = await db.findOne(
    "DoseOccurrence",
    { _id: occurrenceId, patientId, state: "pending" },
    dbSession,
  );
  if (!settings || !dose) return false;
  return mayCheckMissedDoses(db, patientId, caregiverUserId, dbSession);
}
