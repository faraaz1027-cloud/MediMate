// B4: one question with its answer. What an answer shows is in AnswerParts.jsx.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import ConfirmDialog from "../../shared/ConfirmDialog.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import MoreMenu from "../../shared/MoreMenu.jsx";
import Notice from "../../shared/Notice.jsx";
import { useMessage } from "../../shared/message.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import AnswerParts from "./AnswerParts.jsx";

export default function Answer({ api, path, canEdit }) {
  const { data: answer, error, isLoading, reload } = useLoad(api, path);
  const { save, isSaving, error: saveError } = useSave(api);
  const showMessage = useMessage();
  const [isDeleting, setIsDeleting] = useState(false);

  if (isLoading) return <LoadingRows label="Loading answer" rows={2} />;
  if (error) return <LoadError error={error} onRetry={reload} />;

  async function rate(rating) {
    const expectedRevision = answer.revision;
    const saved = await save("PATCH", path + "/feedback", {
      expectedRevision,
      rating,
    });
    if (!saved) return;
    showMessage("Thank you for your feedback.");
    reload();
  }

  async function deleteAnswer() {
    const expectedRevision = answer.revision;
    const saved = await save("DELETE", path, { expectedRevision });
    setIsDeleting(false);
    if (!saved) return;
    showMessage("Question deleted.");
    window.location.hash = pageLink("medicines", "ask");
  }

  return (
    <section className="stack" aria-label="Answer">
      {answer.previousAnswerId && (
        <a
          className="text-link"
          href={pageLink("medicines", "ask", answer.previousAnswerId)}
        >
          See the question before this one
        </a>
      )}
      <p className="question">{answer.question}</p>
      <div className="card">
        <AnswerParts answer={answer} />
        {answer.reason === "ingredient_lists" && (
          <a
            className="button button-secondary"
            href={pageLink("medicines", "ingredient-check")}
          >
            Compare in Ingredient check
          </a>
        )}
        {answer.itemChanged && (
          <Notice tone="warning">
            A medicine changed after this answer. Ask again to be sure.
          </Notice>
        )}
        {saveError && <Notice>{saveError.message}</Notice>}
        <div className="answer-footer">
          <span className="small">{describeOrigin(answer)}</span>
          {canEdit && (
            <div className="answer-actions">
              <RateButton
                label="Helpful"
                icon="thumb-up"
                isChosen={answer.rating === "helpful"}
                isBusy={isSaving}
                onClick={() => rate("helpful")}
              />
              <RateButton
                label="Not helpful"
                icon="thumb-down"
                isChosen={answer.rating === "unhelpful"}
                isBusy={isSaving}
                onClick={() => rate("unhelpful")}
              />
              <MoreMenu
                label="Answer actions"
                actions={[
                  {
                    label: "Delete question",
                    isDelete: true,
                    onSelect: () => setIsDeleting(true),
                  },
                ]}
              />
            </div>
          )}
        </div>
      </div>
      {isDeleting && (
        <ConfirmDialog
          title="Delete this question?"
          confirmLabel="Delete question"
          isBusy={isSaving}
          onConfirm={deleteAnswer}
          onCancel={() => setIsDeleting(false)}
        >
          <p>The question, the answer and its sources are cleared for good.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

function describeOrigin(answer) {
  if (isEmergency(answer)) return "Written by MediMate, not by AI.";
  if (answer.answeredBy === "ai" && answer.citations.length > 0) {
    return "Written by AI. Check it against the sources.";
  }
  if (answer.reason === "ingredient_lists") {
    return "Found in your confirmed ingredient lists.";
  }
  return "";
}

function isEmergency(answer) {
  return ["emergency", "self_harm"].includes(answer.reason);
}

function RateButton({ label, icon, isChosen, isBusy, onClick }) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      aria-pressed={isChosen}
      disabled={isBusy}
      onClick={onClick}
    >
      <Icon name={icon} />
    </button>
  );
}
