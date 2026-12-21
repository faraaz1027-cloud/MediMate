// B4 Ask: what is saved in the database. Owner: Faraaz.
import { Id, Mixed, defineModel } from "../../core/define-model.js";

// A question with its answer.
defineModel(
  "EducationalAnswer",
  "educationalAnswers",
  {
    patientId: Id,
    cabinetItemId: Id,
    cabinetRevision: Number,
    medicineName: String,
    question: String,
    outcome: String,
    reason: String,
    citations: [Mixed],
    createdBy: Id,
    rating: String,
    comment: String,
    deletedAt: Date,
    // Added with the AI version of B4. Older questions do not have these.
    askedAt: Date,
    medicines: [{ _id: false, id: String, name: String, revision: Number }],
    answerText: String, // from the labels or the ingredient lists
    generalText: String, // from the AI's general knowledge, without a source
    isPersonal: Boolean, // true shows that a doctor or pharmacist decides
    previousAnswerId: Id, // the answer before a follow-up question
    warning: String,
    answeredBy: String, // "ai", "app" or "label"
    modelName: String,
    usedAi: Boolean, // true when the question counted towards the daily limit
    aiRequests: Number, // how many requests this answer took
    aiProblem: String, // why there was no AI answer
    reuseKey: String,
  },
  [
    [{ patientId: 1, reuseKey: 1 }, {}],
    [{ usedAi: 1, askedAt: 1 }, {}],
  ],
);

// Whether the owner lets medicine details go to the AI service.
defineModel(
  "AskSettings",
  "askSettings",
  {
    patientId: Id,
    isAllowed: Boolean,
    changedBy: Id,
    changedAt: Date,
  },
  [[{ patientId: 1 }, { unique: true }]],
);
