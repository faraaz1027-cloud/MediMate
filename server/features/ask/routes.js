// B4 Ask: the web addresses for questions, saved answers and AI settings.
// Owner: Faraaz. How an answer is found is in find-answer.js.
import { createRequestChecks } from "../../core/request-checks.js";
import { createAnswerFinder } from "./find-answer.js";
import {
  ANSWERS_PER_PAGE,
  COMMENT_MAX_LENGTH,
  MEDICINES_MAX,
  QUESTION_MAX_LENGTH,
  hasPersonalDetails,
} from "./rules.js";

export function installAsk(patient, core, groq) {
  const { db, csrf, now, requirePermission, saveOnce, stopWithError } = core;
  const { parseId, checkAllowedFields, toPublic, sendData } = core;
  const { stopWithFieldError, checkRevision, checkQuery } =
    createRequestChecks(stopWithError);
  const finder = createAnswerFinder(core, groq);

  // --- Permission to use AI ------------------------------------------------

  patient.get(
    "/ask-settings",
    requirePermission("cabinet.read"),
    async (req, res) => {
      const settings = await db.findOne("AskSettings", {
        patientId: req.patient._id,
      });
      sendData(req, res, {
        isAiConnected: groq.isEnabled,
        isAllowed: settings?.isAllowed === true,
        revision: settings?.revision ?? null,
        answersLeft: await finder.countAnswersLeft(),
        dailyLimit: finder.dailyLimit,
      });
    },
  );

  // Only the patient's owner decides whether medicine details may go to Groq.
  patient.put(
    "/ask-settings",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const fields = ["isAllowed", "expectedRevision"];
      const input = checkAllowedFields(req.body, fields, fields);
      checkRevision(input.expectedRevision, "expectedRevision", true);
      if (typeof input.isAllowed !== "boolean") {
        stopWithFieldError("isAllowed", "Choose yes or no.");
      }
      if (String(req.patient.ownerUserId) !== String(req.actorId)) {
        stopWithError(403, "FORBIDDEN", "Only the owner can change this.");
      }
      await saveOnce(
        req,
        res,
        "cabinet.write",
        (dbSession) => saveSettings(req, input, dbSession),
        200,
      );
    },
  );

  async function saveSettings(req, input, dbSession) {
    const patientId = req.patient._id;
    const old = await db.findOne("AskSettings", { patientId }, dbSession);
    if ((old?.revision ?? null) !== input.expectedRevision)
      stopBecauseChanged();
    const values = {
      patientId,
      isAllowed: input.isAllowed,
      changedBy: req.actorId,
      changedAt: now(),
    };
    const saved = old
      ? await db.update(
          "AskSettings",
          { _id: old._id, revision: old.revision },
          values,
          dbSession,
        )
      : await db.insert("AskSettings", values, dbSession);
    return toPublic(saved);
  }

  function stopBecauseChanged() {
    stopWithError(
      409,
      "REVISION_CONFLICT",
      "This changed on another device. Reload and try again.",
    );
  }

  // --- Ask a question ------------------------------------------------------

  patient.post(
    "/educational-answers",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const input = checkAllowedFields(
        req.body,
        ["question", "medicineIds", "cabinetItemId", "previousAnswerId"],
        ["question"],
      );
      const question = readQuestion(input.question);
      const medicineIds = readMedicineIds(input);
      const earlier = await findEarlierAnswer(req, input, medicineIds);

      // Groq can take seconds, so the answer is found before the database
      // transaction starts.
      let answer = null;
      async function findAnswerBeforeSaving() {
        answer = await finder.findAnswer(req, question, medicineIds, earlier);
      }

      await saveOnce(
        req,
        res,
        "cabinet.write",
        async (dbSession) => {
          if (!answer) await findAnswerBeforeSaving();
          // The same question about the same labels reuses the saved answer.
          if (answer.savedId) return { id: answer.savedId };
          const saved = await db.insert(
            "EducationalAnswer",
            {
              patientId: req.patient._id,
              createdBy: req.actorId,
              askedAt: now(),
              question,
              ...answer,
            },
            dbSession,
          );
          // Only the number is returned. A deleted answer can then never come
          // back when the browser repeats this request.
          return { id: String(saved._id) };
        },
        201,
        findAnswerBeforeSaving,
      );
    },
  );

  function readQuestion(value) {
    const question = typeof value === "string" ? value.trim() : "";
    if (!question || question.length > QUESTION_MAX_LENGTH) {
      stopWithFieldError(
        "question",
        `Write a question of 1–${QUESTION_MAX_LENGTH} characters.`,
      );
    }
    if (hasPersonalDetails(question)) {
      stopWithFieldError(
        "question",
        "Remove phone numbers and email addresses from your question.",
      );
    }
    return question;
  }

  // For a follow-up question. Returns null when there is no earlier answer, or
  // when it was about a medicine that the person has now left out.
  async function findEarlierAnswer(req, input, medicineIds) {
    if (!input.previousAnswerId) return null;
    const answer = await db.findOne("EducationalAnswer", {
      _id: parseId(input.previousAnswerId),
      patientId: req.patient._id,
      deletedAt: null,
    });
    if (!answer) return null;
    const ticked = medicineIds.map(String);
    const isAllTicked = getMedicines(answer).every((medicine) =>
      ticked.includes(String(medicine.id)),
    );
    return isAllTicked ? answer : null;
  }

  // Questions saved before the AI version only know one medicine.
  function getMedicines(answer) {
    if (answer.medicines?.length) return answer.medicines;
    if (!answer.cabinetItemId) return [];
    return [{ id: answer.cabinetItemId, revision: answer.cabinetRevision }];
  }

  // Accepts a list of medicines, or one medicine as `cabinetItemId`.
  // The list may be empty: not every question is about a medicine.
  function readMedicineIds({ medicineIds, cabinetItemId }) {
    const ids = cabinetItemId ? [cabinetItemId] : medicineIds;
    const isValid =
      Array.isArray(ids) &&
      ids.length <= MEDICINES_MAX &&
      new Set(ids).size === ids.length;
    if (!isValid) {
      stopWithFieldError(
        "medicineIds",
        `Choose up to ${MEDICINES_MAX} medicines.`,
      );
    }
    return ids.map(parseId);
  }

  // --- Saved questions -----------------------------------------------------

  patient.get(
    "/educational-answers",
    requirePermission("cabinet.read"),
    async (req, res) => {
      checkQuery(req, ["before", "q", "medicineId", "cursor"]);
      const { q, medicineId, cursor } = req.query;
      const before = req.query.before || cursor;
      const filter = { patientId: req.patient._id, deletedAt: null };
      if (before) filter._id = { $lt: parseId(before) };
      if (medicineId) filter["medicines.id"] = String(parseId(medicineId));
      if (q) {
        // Escape special characters, so "(" is searched as a normal letter.
        const safeText = q.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.question = { $regex: safeText, $options: "i" };
      }

      const newestFirst = { _id: -1 };
      const answers = await db.findMany(
        "EducationalAnswer",
        filter,
        ANSWERS_PER_PAGE + 1,
        undefined,
        newestFirst,
      );
      const page = answers.slice(0, ANSWERS_PER_PAGE);
      const hasMore = answers.length > ANSWERS_PER_PAGE;
      const next = hasMore ? String(page.at(-1)._id) : null;
      const summaries = page.map((answer) => ({
        id: String(answer._id),
        question: answer.question,
        medicineName: answer.medicineName,
        outcome: answer.outcome,
        createdAt: answer.createdAt,
      }));
      sendData(req, res, { answers: summaries, next }, 200, {
        nextCursor: next,
      });
    },
  );

  async function findSavedAnswer(req, dbSession) {
    const answer = await db.findOne(
      "EducationalAnswer",
      { _id: parseId(req.params.answerId), patientId: req.patient._id },
      dbSession,
    );
    if (!answer || answer.deletedAt) {
      stopWithError(404, "NOT_FOUND", "Question not found.");
    }
    return answer;
  }

  patient.get(
    "/educational-answers/:answerId",
    requirePermission("cabinet.read"),
    async (req, res) => {
      const answer = await findSavedAnswer(req);
      const changes = await Promise.all(
        getMedicines(answer).map((medicine) => hasChanged(req, medicine)),
      );
      sendData(req, res, {
        ...toPublic(answer),
        itemChanged: changes.some(Boolean),
      });
    },
  );

  async function hasChanged(req, { id, revision }) {
    const medicine = await db.findOne("CabinetItem", {
      _id: parseId(String(id)),
      patientId: req.patient._id,
    });
    return medicine?.status !== "active" || medicine.revision !== revision;
  }

  patient.patch(
    "/educational-answers/:answerId/feedback",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const input = checkAllowedFields(
        req.body,
        ["expectedRevision", "rating", "comment"],
        ["expectedRevision", "rating"],
      );
      const { expectedRevision, rating, comment = "" } = input;
      checkRevision(expectedRevision);
      if (!["helpful", "unhelpful"].includes(rating)) {
        stopWithFieldError("rating", "Choose helpful or unhelpful.");
      }
      if (typeof comment !== "string" || comment.length > COMMENT_MAX_LENGTH) {
        stopWithFieldError("comment", "The comment is too long.");
      }
      const changes = { rating, comment: comment.trim() };
      await changeAnswer(req, res, expectedRevision, changes);
    },
  );

  // Deleting clears everything that was written. An empty record stays, so the
  // daily count and the change log remain correct.
  patient.delete(
    "/educational-answers/:answerId",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const { expectedRevision } = checkAllowedFields(
        req.body,
        ["expectedRevision"],
        ["expectedRevision"],
      );
      checkRevision(expectedRevision);
      const changes = {
        question: "",
        medicineName: "",
        medicines: [],
        answerText: "",
        generalText: "",
        warning: "",
        citations: [],
        reuseKey: "",
        rating: null,
        comment: "",
        deletedAt: now(),
      };
      const extra = { deleted: true };
      await changeAnswer(req, res, expectedRevision, changes, extra);
    },
  );

  // `extra` is added to the reply.
  async function changeAnswer(req, res, expectedRevision, changes, extra) {
    await saveOnce(
      req,
      res,
      "cabinet.write",
      async (dbSession) => {
        const answer = await findSavedAnswer(req, dbSession);
        if (answer.revision !== expectedRevision) stopBecauseChanged();
        await db.update(
          "EducationalAnswer",
          { _id: answer._id, revision: answer.revision },
          changes,
          dbSession,
        );
        return { id: String(answer._id), ...extra };
      },
      200,
    );
  }
}
