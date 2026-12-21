// Finds which medicine and which time belong to a dose. Used wherever a page or
// a report would otherwise show an ID number (C1, C3 and C4).

async function findMany(db, model, patientId, ids, dbSession) {
  const uniqueIds = [...new Set(ids.filter(Boolean).map(String))];
  if (uniqueIds.length === 0) return new Map();
  const records = await db.findMany(
    model,
    { _id: { $in: uniqueIds }, patientId },
    uniqueIds.length,
    dbSession,
  );
  return new Map(records.map((record) => [String(record._id), record]));
}

// Returns a Map from dose ID to { medicineText, dueAtUTC, state }.
export async function findDoses(db, patientId, doseIds, dbSession) {
  const doses = await findMany(
    db,
    "DoseOccurrence",
    patientId,
    doseIds,
    dbSession,
  );
  const versions = await findMany(
    db,
    "ScheduleVersion",
    patientId,
    [...doses.values()].map((dose) => dose.scheduleVersionId),
    dbSession,
  );
  const described = new Map();
  for (const [doseId, dose] of doses) {
    const source = versions.get(String(dose.scheduleVersionId))?.sourceSnapshot;
    described.set(doseId, {
      medicineText: source?.medicineText || "Medicine name not available",
      dueAtUTC: dose.dueAtUTC,
      state: dose.state,
    });
  }
  return described;
}

// A missed dose has its own record, and an automatic task points to that record.
// Returns a Map from that record's ID to the same details as findDoses.
export async function findMissedDoses(db, patientId, followupIds, dbSession) {
  const followups = await findMany(
    db,
    "DoseFollowup",
    patientId,
    followupIds,
    dbSession,
  );
  const doseIds = [...followups.values()].map((one) => one.occurrenceId);
  const doses = await findDoses(db, patientId, doseIds, dbSession);
  const described = new Map();
  for (const [followupId, followup] of followups) {
    const dose = doses.get(String(followup.occurrenceId));
    if (dose) described.set(followupId, dose);
  }
  return described;
}
