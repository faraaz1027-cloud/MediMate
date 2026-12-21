// What the app knows for sure about a medicine: its confirmed ingredients and
// its saved label. Used by B3 Ingredient check and B4 Ask. Owner: Faraaz.

export function createMedicineFacts(db) {
  // The RxNorm number of a medicine, or null when the person typed it.
  async function findProductId(medicine, dbSession) {
    if (medicine.entryType !== "external" || !medicine.sourceRecordId) {
      return null;
    }
    const source = await db.findOne(
      "SourceRecord",
      {
        _id: medicine.sourceRecordId,
        provider: "rxnorm",
        matchStatus: "selected",
      },
      dbSession,
    );
    return source?.externalId || null;
  }

  // The ingredients a person confirmed. Null when nobody has, or when the
  // medicine changed afterwards.
  async function findIngredients(medicine, productId, dbSession) {
    const confirmation = await db.findOne(
      "IngredientConfirmation",
      { patientId: medicine.patientId, cabinetItemId: medicine._id },
      dbSession,
    );
    if (!confirmation) return null;
    const source = await db.findOne(
      "SourceRecord",
      {
        _id: confirmation.sourceRecordId,
        provider: "rxnorm_ingredients",
        matchStatus: "confirmed",
      },
      dbSession,
    );
    const isCurrent =
      medicine.status === "active" &&
      source &&
      confirmation.cabinetRevision === medicine.revision &&
      confirmation.productId === productId &&
      confirmation.ingredients.length > 0;
    return isCurrent ? { confirmation, source } : null;
  }

  // The saved FDA label. Null when there is none, or when the medicine changed
  // after the label was chosen. `isSourceMissing` marks a damaged record.
  async function findLabel(medicine, productId, dbSession) {
    const card = await db.findOne(
      "MedicineCard",
      { patientId: medicine.patientId, cabinetItemId: medicine._id },
      dbSession,
    );
    const isCurrent =
      medicine.status === "active" &&
      productId &&
      card?.availability === "available" &&
      card.itemSnapshot?.revision === medicine.revision &&
      card.itemSnapshot?.rxcui === productId;
    if (!isCurrent) return null;
    const source = await db.findOne(
      "SourceRecord",
      { _id: card.sourceRecordId, provider: "openfda" },
      dbSession,
    );
    return { card, source, isSourceMissing: !source };
  }

  async function collectFacts(medicine, dbSession) {
    const productId = await findProductId(medicine, dbSession);
    return {
      medicine,
      productId,
      ingredients: await findIngredients(medicine, productId, dbSession),
      label: await findLabel(medicine, productId, dbSession),
    };
  }

  return { findProductId, collectFacts };
}
