// A4 Pharmacies: what is saved in the database. Owner: Sadat.
import { Id, Mixed, defineModel } from "../../core/define-model.js";

// The preferred pharmacy of a patient, as the map showed it.
defineModel(
  "PharmacyPreference",
  "pharmacyPreferences",
  {
    patientId: Id,
    externalPlaceKey: String,
    listingSnapshot: Mixed,
    sourceUrl: String,
    retrievedAt: Date,
    dataTimestamp: Date,
    savedByUserId: Id,
  },
  [[{ patientId: 1 }, { unique: true }]],
);
