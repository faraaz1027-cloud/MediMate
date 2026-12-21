// C3: one missed dose: what is known, who has seen it, and what to do next.
import { pageLink } from "../../app/navigation.js";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatDateTime, formatWhen, fromUtc } from "../../shared/dates.js";
import { useMessage } from "../../shared/message.js";
import { describeMessage } from "../../shared/telegramText.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import { useShowOnScreen } from "../../shared/useShowOnScreen.js";
import { readMedicineName } from "../cabinet/medicineNames.js";
import ResultForm from "./ResultForm.jsx";
import { doseSentences, resultNames, statuses } from "./missedDoseText.js";

export default function MissedDoseDetails({ api, path, canRecord, onChanged }) {
  const { data: missedDose, error, reload } = useLoad(api, path);
  const { save, isSaving, error: saveError } = useSave(api);
  const showMessage = useMessage();
  const box = useShowOnScreen();

  function finishChange(message) {
    showMessage(message);
    reload();
    onChanged();
  }

  async function markAsSeen() {
    const saved = await save("POST", path + "/acknowledge", {
      expectedRevision: missedDose.revision,
    });
    if (saved) finishChange("Marked as seen.");
  }

  return (
    <section className="card" aria-label="Missed dose" ref={box}>
      {error && <LoadError error={error} onRetry={reload} />}
      {!error && !missedDose && <LoadingRows label="Loading missed dose" />}
      {missedDose && (
        <>
          <Facts missedDose={missedDose} />
          {saveError && <Notice>{saveError.message}</Notice>}
          {canRecord && missedDose.status === "overdue-unconfirmed" && (
            <Button isBusy={isSaving} onClick={markAsSeen}>
              I have seen this
            </Button>
          )}
          {canRecord && missedDose.status !== "resolved" && (
            <ResultForm
              api={api}
              path={path}
              missedDose={missedDose}
              onSaved={() => finishChange("Result saved.")}
            />
          )}
        </>
      )}
    </section>
  );
}

function Facts({ missedDose }) {
  const { title, details } = readMedicineName(missedDose.medicineText);
  const status = statuses[missedDose.status];
  const doseDay = fromUtc(missedDose.dueAtUTC).date;
  return (
    <>
      <div>
        <div className="title-and-badge">
          <h2 className="page-title">{title}</h2>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <p className="small">
          {[details, formatDateTime(missedDose.dueAtUTC)]
            .filter(Boolean)
            .join(", ")}
        </p>
      </div>
      <p className="text">
        <strong>{doseSentences[missedDose.doseState]}</strong>
      </p>
      <ul className="plain-list">
        {getStory(missedDose).map((sentence) => (
          <li key={sentence}>{sentence}</li>
        ))}
      </ul>
      <div className="button-row">
        <a
          className="text-link"
          href={pageLink("care-team", "tasks", missedDose.taskId)}
        >
          Open task
        </a>
        <a className="text-link" href={pageLink("today", "doses", doseDay)}>
          See the doses of that day
        </a>
      </div>
    </>
  );
}

// What happened after the dose was missed, one sentence each.
function getStory(missedDose) {
  const { dueAtUTC, notices, attempts } = missedDose;
  const when = (time) => formatWhen(time, dueAtUTC);
  const sentences = [];

  // The newest message comes first in the list from the server.
  const [message] = notices;
  if (message) {
    const sentence = describeMessage({
      what: "Telegram message",
      message,
      attempts: attempts.filter((one) => one.jobId === message.id),
      near: dueAtUTC,
    });
    sentences.push(sentence);
  }
  if (missedDose.acknowledgedAt) {
    const { acknowledgedByName, acknowledgedAt } = missedDose;
    sentences.push(`Seen by ${acknowledgedByName} ${when(acknowledgedAt)}`);
  } else if (missedDose.status !== "resolved") {
    sentences.push(`${missedDose.caregiverName} is asked to check`);
  }
  if (missedDose.status === "resolved") {
    const { resolvedByName, resolvedAt, outcome, note } = missedDose;
    const who = resolvedByName ? ` by ${resolvedByName}` : "";
    sentences.push(`${resultNames[outcome]}, saved ${when(resolvedAt)}${who}`);
    if (note) sentences.push(`Note: ${note}`);
  }
  return sentences;
}
