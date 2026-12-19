// Account: people, patients and who may help. Shared by all features.
import { Id, defineModel } from "../../core/define-model.js";

// A person who can sign in. The password itself is never saved, only a hash.
defineModel(
  "User",
  "users",
  {
    emailNormalized: { type: String, required: true },
    displayName: String,
    passwordHash: String,
  },
  [[{ emailNormalized: 1 }, { unique: true }]],
);

// Someone whose medicines are tracked. The owner has every right.
defineModel("Patient", "patients", {
  scheduleFence: { type: Number, select: false },
  ownerUserId: Id,
  displayName: String,
  timezone: String,
  status: String,
});

// What one caregiver may do for one patient. `revokedAt` ends it.
defineModel(
  "AccessGrant",
  "accessGrants",
  { patientId: Id, userId: Id, permissions: [String], revokedAt: Date },
  [[{ patientId: 1, userId: 1 }, { unique: true }]],
);

// One signed-in browser. MongoDB deletes it after `expiresAt`.
defineModel(
  "Session",
  "sessions",
  { tokenHash: String, csrfToken: String, userId: Id, expiresAt: Date },
  [
    [{ tokenHash: 1 }, { unique: true }],
    [{ expiresAt: 1 }, { expireAfterSeconds: 0 }],
  ],
);
