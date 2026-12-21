// B4 Ask. Owner: Faraaz.
//   #/medicines/ask        ask a question
//   #/medicines/ask/all    every saved question
//   #/medicines/ask/{id}   one saved question, where follow-ups can be asked
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import AiPermission from "./AiPermission.jsx";
import AllQuestions from "./AllQuestions.jsx";
import Answer from "./Answer.jsx";
import MedicinesInUse from "./MedicinesInUse.jsx";
import RecentQuestions from "./RecentQuestions.jsx";

const QUESTION_MAX_LENGTH = 500;
const MEDICINES_MAX = 20;

// They show that Ask can answer more than questions about labels.
const suggestions = [
  "What warnings are on the labels?",
  "What is each medicine used for?",
  "What is high blood pressure?",
  "How do I add a medicine?",
];
const labelSuggestions = [
  "What warnings are on the labels?",
  "How should these medicines be stored?",
  "What is each medicine used for?",
];

export default function AskPage({ api, patientId, canEdit, isOwner, detail }) {
  const base = `/patients/${patientId}`;
  if (detail === "all") return <AllQuestions api={api} base={base} />;
  return (
    <AskScreen
      api={api}
      base={base}
      canEdit={canEdit}
      isOwner={isOwner}
      openAnswerId={detail}
    />
  );
}

function AskScreen({ api, base, canEdit, isOwner, openAnswerId }) {
  const medicines = useLoad(api, base + "/medicine-facts");
  const settings = useLoad(api, base + "/ask-settings");
  // Everything is included until the person leaves a medicine out.
  const [leftOutIds, setLeftOutIds] = useState([]);

  if (medicines.isLoading || settings.isLoading) {
    return <LoadingRows label="Loading your medicines" />;
  }
  const failed = [medicines, settings].find((one) => one.error);
  if (failed) return <LoadError error={failed.error} onRetry={failed.reload} />;
  const isAiOn = settings.data.isAiConnected && settings.data.isAllowed;
  // Without AI, every answer comes from the medicines.
  if (medicines.data.length === 0 && !settings.data.isAiConnected) {
    return (
      <div className="empty">
        <p>Add a medicine first. Then you can ask about it here.</p>
        <a
          className="button button-go"
          href={pageLink("medicines", "cabinet", "add")}
        >
          Add medicine
        </a>
      </div>
    );
  }

  const includedIds = medicines.data
    .map((medicine) => medicine.id)
    .filter((id) => !leftOutIds.includes(id))
    .slice(0, MEDICINES_MAX);

  const aiPermission = (
    <AiPermission
      api={api}
      path={base + "/ask-settings"}
      settings={settings.data}
      isOwner={isOwner && canEdit}
      onSaved={settings.reload}
    />
  );

  return (
    <div className="ask-page">
      <div className="stack">
        {!isAiOn && aiPermission}
        {openAnswerId && (
          <Answer
            key={openAnswerId}
            api={api}
            path={`${base}/educational-answers/${openAnswerId}`}
            canEdit={canEdit}
          />
        )}
        {canEdit ? (
          <QuestionForm
            api={api}
            base={base}
            medicineIds={includedIds}
            openAnswerId={openAnswerId}
            isAiOn={isAiOn}
            onAnswered={settings.reload}
          />
        ) : (
          <p className="small">You can read questions, but not ask new ones.</p>
        )}
      </div>

      <aside className="stack">
        {medicines.data.length > 0 && (
          <MedicinesInUse
            medicines={medicines.data}
            includedIds={includedIds}
            onToggle={(id) =>
              setLeftOutIds((old) =>
                old.includes(id)
                  ? old.filter((one) => one !== id)
                  : [...old, id],
              )
            }
          />
        )}
        <RecentQuestions api={api} base={base} openAnswerId={openAnswerId} />
        {isAiOn && (
          <div>
            <p className="small">
              {settings.data.answersLeft} of {settings.data.dailyLimit} AI
              answers left today
            </p>
            {aiPermission}
          </div>
        )}
      </aside>
    </div>
  );
}

function QuestionForm({
  api,
  base,
  medicineIds,
  openAnswerId,
  isAiOn,
  onAnswered,
}) {
  const { save, isSaving, error } = useSave(api);
  const [question, setQuestion] = useState("");
  const isFollowUp = isAiOn && Boolean(openAnswerId);
  const canAsk = isAiOn || medicineIds.length > 0;

  async function ask(text) {
    const body = { question: text, medicineIds };
    if (isFollowUp) body.previousAnswerId = openAnswerId;
    const saved = await save("POST", base + "/educational-answers", body);
    if (!saved) return;
    setQuestion("");
    onAnswered();
    window.location.hash = pageLink("medicines", "ask", saved.id);
  }

  return (
    <section className="stack" aria-label="Ask a question">
      {!openAnswerId && (
        <h2 className="section-title">What would you like to know?</h2>
      )}
      {!isFollowUp && (
        <div className="chips" role="group" aria-label="Suggested questions">
          {(isAiOn ? suggestions : labelSuggestions).map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="chip"
              disabled={isSaving || !canAsk}
              onClick={() => ask(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
      <form
        className="question-box"
        onSubmit={(event) => {
          event.preventDefault();
          ask(question.trim());
        }}
      >
        <input
          aria-label="Your question"
          placeholder={getPlaceholder(isAiOn, isFollowUp)}
          required
          maxLength={QUESTION_MAX_LENGTH}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <Button
          kind="go"
          icon="message"
          type="submit"
          isBusy={isSaving}
          disabled={!canAsk}
        >
          {isSaving ? "Looking…" : "Ask"}
        </Button>
      </form>
      {openAnswerId && (
        <a className="text-link" href={pageLink("medicines", "ask")}>
          Start a new question
        </a>
      )}
      {!canAsk && (
        <p className="small">Tick at least one medicine to ask about.</p>
      )}
      {error && <Notice>{error.fields?.[0]?.message || error.message}</Notice>}
      <p className="small">
        {isAiOn
          ? "Groq, an AI service, receives your question, the names and ingredients of the ticked medicines, and label text. A follow-up also sends the answer above. It never gets your name or notes. Leave personal details out of your question. "
          : "Answers come from your saved lists and labels. "}
        For advice about your treatment, ask a doctor or pharmacist.
      </p>
    </section>
  );
}

function getPlaceholder(isAiOn, isFollowUp) {
  if (isFollowUp) return "Ask a follow-up";
  return isAiOn ? "Ask anything" : "Ask about your medicines";
}
