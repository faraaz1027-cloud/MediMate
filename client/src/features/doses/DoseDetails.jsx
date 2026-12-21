// C2: what happened to one dose, in plain sentences. Opens under its row.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { useMessage } from "../../shared/message.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import ChangeRecordForm from "./ChangeRecordForm.jsx";
import { getDoseStory } from "./doseText.js";

const REMINDER_TRIES_MAX = 3;

export default function DoseDetails({
  api,
  path,
  dose,
  now,
  canRecord,
  reminders: settings,
  onChanged,
}) {
  // Loads again after every change of this dose.
  const { data, error, reload } = useLoad(api, path, dose.actionRevision);
  const { save, isSaving, error: sendError } = useSave(api);
  const showMessage = useMessage();
  const [isChanging, setIsChanging] = useState(false);

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data) return <LoadingRows label="Loading details" rows={1} />;

  const story = getDoseStory(data);
  const isRecorded = dose.state === "taken" || dose.state === "skipped";
  const canSend =
    settings?.enabled && settings.configured && settings.channelLinked;
  const unsent =
    canSend && data.reminders.find((one) => canBeSentAgain(one, dose, now));

  async function sendAgain() {
    const saved = await save("POST", `${path}/reminders/${unsent.id}/retry`, {
      expectedRevision: unsent.revision,
    });
    if (!saved) return;
    showMessage("The reminder will be sent again.");
    reload();
  }

  return (
    <div className="dose-details">
      <p className="small">{formatDateTime(dose.dueAtUTC)}</p>
      {story.length === 0 && (
        <p className="text">Nothing has been recorded for this dose.</p>
      )}
      <ul className="plain-list">
        {story.map((line) => (
          <li key={line.id}>
            <span>{line.text}</span>
            {line.reason && <span className="small">Why: {line.reason}</span>}
          </li>
        ))}
      </ul>
      {dose.state === "taken" && <StockLine dose={dose} />}
      {sendError && <Notice>{sendError.message}</Notice>}
      {unsent && (
        <Button isBusy={isSaving} onClick={sendAgain}>
          Send the reminder again
        </Button>
      )}
      {canRecord && isRecorded && !isChanging && (
        <Button kind="quiet" onClick={() => setIsChanging(true)}>
          Change this record
        </Button>
      )}
      {isChanging && (
        <ChangeRecordForm
          api={api}
          path={path}
          dose={dose}
          onCancel={() => setIsChanging(false)}
          onSaved={() => {
            setIsChanging(false);
            onChanged();
          }}
        />
      )}
    </div>
  );
}

// The server has the same rule. This only hides a button that cannot work.
function canBeSentAgain(reminder, dose, now) {
  return (
    ["failed", "disabled", "suppressed"].includes(reminder.status) &&
    reminder.attemptCount < REMINDER_TRIES_MAX &&
    reminder.expiresAtUTC > now &&
    reminder.actionRevision === dose.actionRevision &&
    dose.state === "pending"
  );
}

function StockLine({ dose }) {
  if (dose.stockSyncStatus === "applied") {
    return <p className="text">Subtracted from the stock.</p>;
  }
  if (dose.stockSyncStatus === "already_counted") {
    return <p className="text">Already included in your stock count.</p>;
  }
  if (dose.stockSyncStatus !== "needs_review") return null;
  return (
    <p className="text">
      Not subtracted from the stock yet.{" "}
      <a
        className="text-link"
        href={pageLink("refills", "stock", dose.cabinetItemId)}
      >
        Check the stock
      </a>
    </p>
  );
}
