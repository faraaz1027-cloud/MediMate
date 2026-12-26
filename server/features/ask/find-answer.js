// B4 Ask: decides how to answer a question. Owner: Faraaz.
//
//   1. In an emergency, the app says who to call. No AI, so no waiting.
//   2. Questions about ingredients, or about taking medicines together, are
//      answered by the app from confirmed lists (answer-from-lists.js).
//   3. "Who should not use this?" shows the label's own words, without AI.
//   4. Every other question goes to Groq (ai-request.js). The reply has a part
//      from the labels and a part from general knowledge. Both are checked
//      before anyone sees them (ai-checks.js).
//   5. If the AI is off, busy or wrong, exact label text is shown instead
//      (find-label-text.js).
import { createHash } from "node:crypto";
import { createMedicineFacts } from "../ingredient-check/medicine-facts.js";
import { checkReply } from "./ai-checks.js";
import { buildRequest } from "./ai-request.js";
import {
  answerAboutIngredient,
  answerAboutTogether,
} from "./answer-from-lists.js";
import {
  findExactText,
  pickDoNotUseText,
  pickLabelText,
} from "./find-label-text.js";
import { GroqError } from "./groq.js";
import {
  AI_QUESTIONS_PER_MINUTE,
  DAILY_AI_LIMIT,
  asksForDose,
  findEmergency,
  findQuestionKind,
} from "./rules.js";

const MINUTE = 60 * 1000;
const TOGETHER_LABEL_PIECES = 2;
const FALLBACK_LABEL_PIECES = 3;
// The first try, and one more when the checks refuse the whole reply.
const AI_TRIES = 2;
// Change this number when answers are written in a new way. Saved answers from
// before are then no longer reused for the same question.
const ANSWER_VERSION = 2;

export function createAnswerFinder(core, groq) {
  const { db, now, stopWithError } = core;
  const { collectFacts } = createMedicineFacts(db);
  const dailyLimit = Number(process.env.GROQ_DAILY_LIMIT) || DAILY_AI_LIMIT;

  // Returns the fields to save, or { savedId } when the same question was
  // answered before. `earlier` is the open answer, for a follow-up question.
  async function findAnswer(req, question, medicineIds, earlier = null) {
    const medicines = await loadMedicines(req, medicineIds);
    const names = medicines.map((medicine) => medicine.name);
    const basics = {
      cabinetItemId: medicineIds[0],
      medicineName: names.join(", "),
      medicines: medicines.map(({ id, name, revision }) => ({
        id,
        name,
        revision,
      })),
      previousAnswerId: earlier?._id,
      citations: [],
      usedAi: false,
    };

    const kind = findQuestionKind(question, names);
    // The page then says that a doctor or pharmacist decides.
    basics.isPersonal = ["personal", "together", "doNotUse"].includes(kind);

    if (kind === "emergency") {
      return { ...basics, ...showEmergency(findEmergency(question)) };
    }
    if (kind === "together") {
      const answer = answerAboutTogether(question, medicines);
      const labelPieces = pickLabelText(question, listLabels(medicines));
      const bestPieces = labelPieces.slice(0, TOGETHER_LABEL_PIECES);
      if (answer) return { ...basics, ...showListAnswer(answer, bestPieces) };
    }
    if (kind === "doNotUse") {
      const labelPieces = pickDoNotUseText(listLabels(medicines));
      if (labelPieces.length > 0) {
        return { ...basics, ...showLabelOnly(labelPieces) };
      }
    }
    if (kind === "ingredient") {
      const answer = answerAboutIngredient(question, medicines);
      if (answer) return { ...basics, ...showListAnswer(answer) };
    }

    const { pieces, ...aiAnswer } = await tryAi(req, {
      question,
      medicines,
      earlier,
      isPersonal: basics.isPersonal,
    });
    if (aiAnswer.savedId || aiAnswer.outcome) return { ...basics, ...aiAnswer };
    // The checks stop every dose the AI knows from memory.
    if (aiAnswer.aiProblem === "failed_check" && asksForDose(question)) {
      return { ...basics, ...explainDose(), ...aiAnswer };
    }
    const labelAnswer = answerWithoutAi(question, kind, medicines, pieces);
    return { ...basics, ...labelAnswer, ...aiAnswer };
  }

  // `pieces` is missing when AI was never tried.
  function answerWithoutAi(question, kind, medicines, pieces = []) {
    if (kind === "together") {
      const found = pickLabelText(question, listLabels(medicines));
      return showLabelOnly(found.slice(0, TOGETHER_LABEL_PIECES));
    }
    if (kind === "personal") {
      return showLabelOnly(pieces.slice(0, TOGETHER_LABEL_PIECES));
    }
    if (pieces.length > 0) return showBestPieces(pieces);
    return showExactText(question, medicines);
  }

  async function loadMedicines(req, medicineIds) {
    const medicines = [];
    for (const medicineId of medicineIds) {
      const record = await db.findOne("CabinetItem", {
        _id: medicineId,
        patientId: req.patient._id,
      });
      if (!record) stopWithError(404, "NOT_FOUND", "Medicine not found.");
      const { ingredients, label } = await collectFacts(record);
      medicines.push({
        id: String(record._id),
        name: record.displayName,
        strengthText: record.strengthText || "",
        form: record.form || "",
        revision: record.revision,
        ingredients: ingredients?.confirmation.ingredients || null,
        ingredientSource: ingredients?.source || null,
        label,
      });
    }
    return medicines;
  }

  function refuse(reason) {
    return { outcome: "insufficient_evidence", reason, answeredBy: "app" };
  }

  // The saved labels have no doses, so the app says where to find them.
  function explainDose() {
    return {
      outcome: "answered",
      reason: "dose_not_given",
      answeredBy: "app",
      isPersonal: true,
    };
  }

  // The page shows the number to call.
  function showEmergency(reason) {
    return { outcome: "answered", reason, answeredBy: "app" };
  }

  // --- AI ------------------------------------------------------------------

  // Returns a checked AI answer, or { aiProblem } with the reason for none.
  // `pieces` holds the label text to show instead.
  async function tryAi(req, { question, medicines, earlier, isPersonal }) {
    if (!groq.isEnabled) return { aiProblem: "not_connected" };
    const settings = await db.findOne("AskSettings", {
      patientId: req.patient._id,
    });
    if (settings?.isAllowed !== true) return { aiProblem: "not_allowed" };

    const reuseKey = makeReuseKey(question, medicines, earlier);
    const saved = await db.findOne("EducationalAnswer", {
      patientId: req.patient._id,
      reuseKey,
      deletedAt: null,
    });
    if (saved) return { savedId: String(saved._id) };

    const labels = listLabels(medicines);
    let pieces = pickLabelText(question, labels);
    // "Any others?" has no useful words, so look at the earlier question too.
    if (pieces.length === 0 && earlier) {
      pieces = pickLabelText(earlier.question, labels);
    }
    // "Can I stop today?" has none either, but the warnings matter then.
    if (pieces.length === 0 && isPersonal) {
      pieces = pickLabelText("warnings", labels);
    }

    const answersLeft = await countAnswersLeft();
    if (answersLeft === 0) return { aiProblem: "limit", pieces };
    await stopIfTooFast(req.actorId);

    const facts = { question, medicines, labelPieces: pieces };
    let checked = { problems: [] };
    let aiRequests = 0;
    try {
      while (aiRequests < Math.min(AI_TRIES, answersLeft)) {
        const { problems } = checked;
        const request = buildRequest({ ...facts, earlier, problems });
        aiRequests += 1;
        checked = checkReply(await groq.askForJson(request), facts);
        if (checked.isUrgent || checked.labelText || checked.generalText) break;
      }
    } catch (error) {
      if (!(error instanceof GroqError)) throw error;
      // Only a reply counts towards the limit.
      const replies = aiRequests - 1;
      const used = { usedAi: replies > 0, aiRequests: replies };
      return { aiProblem: error.reason, pieces, ...used };
    }

    const used = { usedAi: true, aiRequests, modelName: groq.modelName };
    if (checked.isUrgent) return { ...showEmergency("emergency"), ...used };
    if (!checked.labelText && !checked.generalText) {
      return { aiProblem: "failed_check", pieces, ...used };
    }
    return { ...showAiAnswer(checked, pieces), ...used, reuseKey };
  }

  function showAiAnswer(checked, pieces) {
    const answer = {
      outcome: "answered",
      reason: "ai_answer",
      answeredBy: "ai",
      answerText: checked.labelText,
      generalText: checked.generalText,
      citations: checked.quotes.map(cite),
    };
    if (checked.isPersonal) answer.isPersonal = true;
    const labelPartFailed = checked.problems.some((problem) =>
      problem.startsWith("labelAnswer"),
    );
    // The label's own words take the place of the part that failed.
    if (labelPartFailed) {
      answer.aiProblem = "failed_check";
      const shown = checked.quotes.length > 0 ? checked.quotes : pieces;
      answer.citations = shown.slice(0, FALLBACK_LABEL_PIECES).map(cite);
    }
    return answer;
  }

  // The limit belongs to the Groq account, so every patient counts.
  async function countAnswersLeft() {
    const startOfDay = new Date(now());
    startOfDay.setUTCHours(0, 0, 0, 0);
    const today = { usedAi: true, askedAt: { $gte: startOfDay } };
    const answers = await db.count("EducationalAnswer", today);
    // An answer that needed a second try used two requests.
    const secondTries = await db.count("EducationalAnswer", {
      ...today,
      aiRequests: AI_TRIES,
    });
    return Math.max(0, dailyLimit - answers - secondTries);
  }

  async function stopIfTooFast(actorId) {
    const recent = await db.count("EducationalAnswer", {
      createdBy: actorId,
      usedAi: true,
      askedAt: { $gte: new Date(now().getTime() - MINUTE) },
    });
    if (recent >= AI_QUESTIONS_PER_MINUTE) {
      stopWithError(
        429,
        "RATE_LIMITED",
        "You asked several questions quickly. Wait a minute and try again.",
      );
    }
  }

  // Changes when the question, a medicine, an ingredient list or a label does.
  // A follow-up also depends on the answer before it.
  function makeReuseKey(question, medicines, earlier) {
    const words = question.toLowerCase().match(/[a-z0-9]+/g) || [];
    const facts = medicines.map((medicine) => [
      medicine.id,
      medicine.revision,
      medicine.ingredients?.map((one) => one.externalId) || null,
      medicine.label?.source?.contentHash || null,
      medicine.label?.card?.selectedPassages || null,
    ]);
    return createHash("sha256")
      .update(
        JSON.stringify([ANSWER_VERSION, words, facts, earlier?._id || null]),
      )
      .digest("hex");
  }

  // --- Label text and sources ----------------------------------------------

  function listLabels(medicines) {
    return medicines
      .filter((medicine) => medicine.label && !medicine.label.isSourceMissing)
      .map((medicine) => ({
        medicineName: medicine.name,
        source: medicine.label.source,
        passages: medicine.label.card.selectedPassages,
      }));
  }

  // Used when the AI gave no usable answer: the label text that fits best.
  function showBestPieces(labelPieces) {
    return {
      outcome: "answered",
      reason: "best_label_text",
      answeredBy: "label",
      citations: labelPieces.slice(0, FALLBACK_LABEL_PIECES).map(cite),
    };
  }

  // The answer without AI: exact text from the saved labels.
  function showExactText(question, medicines) {
    const labels = listLabels(medicines);
    if (labels.length === 0) {
      const isDamaged = medicines.some((one) => one.label?.isSourceMissing);
      if (!isDamaged) return refuse("current_label_unavailable");
      return {
        outcome: "error",
        reason: "saved_source_unavailable",
        answeredBy: "app",
      };
    }
    const found = labels.map((label) => {
      const { outcome, reason, passages } = findExactText(
        question,
        label.passages,
      );
      const citations = passages.map((passage) =>
        cite({ ...label, ...passage }),
      );
      return { outcome, reason, citations };
    });
    // With several medicines, one that has an answer is enough.
    const best = found.find((one) => one.outcome === "answered") || found[0];
    return {
      outcome: best.outcome,
      reason: best.reason,
      answeredBy: "label",
      citations: found.flatMap((one) => one.citations),
    };
  }

  // The label's own words and no opinion, for questions an app must not decide.
  function showLabelOnly(labelPieces) {
    if (labelPieces.length === 0) return refuse("personal_advice");
    return {
      outcome: "answered",
      reason: "label_text_only",
      answeredBy: "label",
      answerText:
        "This is what the label says. Ask a doctor or pharmacist for advice.",
      citations: labelPieces.map(cite),
    };
  }

  // An answer the app found in the ingredient lists, with its sources.
  function showListAnswer(answer, labelPieces = []) {
    const lists = answer.medicines
      .filter((medicine) => medicine.ingredientSource)
      .map((medicine) =>
        cite({
          medicineName: medicine.name,
          source: medicine.ingredientSource,
          key: "ingredients",
          index: 0,
          text: medicine.ingredients.map((one) => one.displayName).join(", "),
        }),
      );
    return {
      outcome: "answered",
      reason: "ingredient_lists",
      answeredBy: "app",
      answerText: answer.answerText,
      warning: answer.warning,
      citations: [...lists, ...labelPieces.map(cite)],
    };
  }

  // Saves where a text came from, next to the text itself.
  function cite({ medicineName, source, key, index, text }) {
    return {
      medicineName,
      key,
      index,
      text,
      sourceRecordId: String(source._id),
      provider: source.provider,
      externalId: source.externalId,
      setId: source.snapshot?.setId || null,
      sourceUrl: source.sourceUrl,
      retrievedAt: source.retrievedAt,
      contentHash: source.contentHash,
      sourceVersion: source.sourceVersion,
    };
  }

  return { findAnswer, countAnswersLeft, dailyLimit };
}
