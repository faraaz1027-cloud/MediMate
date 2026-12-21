// C2: one dose: time, medicine, amount and status, with the two main buttons.
import { useState } from "react";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import ConfirmDialog from "../../shared/ConfirmDialog.jsx";
import Icon from "../../shared/Icon.jsx";
import MoreMenu from "../../shared/MoreMenu.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatTime } from "../../shared/dates.js";
import { useMessage } from "../../shared/message.js";
import { formatAmount } from "../../shared/units.js";
import {
  isStrengthInName,
  readMedicineName,
} from "../cabinet/medicineNames.js";
import DoseDetails from "./DoseDetails.jsx";
import { getStatus } from "./doseText.js";
import { useDoseChange } from "./useDoseChange.js";

const SNOOZE_MINUTES = 10;
const SNOOZES_MAX = 3;

export default function DoseRow({
  api,
  base,
  dose,
  isDue,
  now,
  canRecord,
  reminders,
  onChanged,
}) {
  const path = `${base}/doses/${dose.id}`;
  const { change, isSaving, error } = useDoseChange(api, path, dose);
  const showMessage = useMessage();
  const [isOpen, setIsOpen] = useState(false);
  const [isSkipping, setIsSkipping] = useState(false);

  const { title, details } = readMedicineName(dose.medicineText);
  const status = getStatus(dose, isDue);
  const isWaiting = canRecord && isDue && dose.state === "pending";
  // A reminder can be moved only after it was due, and only a few times.
  const canSnooze =
    isWaiting && dose.snoozeCount < SNOOZES_MAX && dose.reminderDueAtUTC <= now;

  async function record(action, message) {
    const saved = await change("/actions", { action });
    setIsSkipping(false);
    if (!saved) return;
    showMessage(message);
    onChanged();
  }

  async function snooze() {
    const saved = await change("/snoozes", { minutes: SNOOZE_MINUTES });
    if (!saved) return;
    showMessage("Reminder moved 10 minutes. The dose time stays the same.");
    onChanged();
  }

  const amount = formatAmount(dose.doseQuantitySnapshot, dose.doseUnitSnapshot);
  const strength = isStrengthInName(dose.medicineText, dose.strengthText)
    ? ""
    : dose.strengthText;
  return (
    <li className="dose-row" data-testid={`dose-${dose.id}`}>
      <div className="dose-line">
        <strong className="dose-clock">{formatTime(dose.dueAtUTC)}</strong>
        <span className="row-text">
          <strong>{title}</strong>
          <span>{[amount, strength, details].filter(Boolean).join(", ")}</span>
        </span>
        <Badge tone={status.tone}>{status.label}</Badge>
        {isWaiting && (
          <span className="dose-buttons">
            <Button
              kind="save"
              icon="check"
              isBusy={isSaving}
              onClick={() => record("taken", "Marked as taken.")}
            >
              Taken
            </Button>
            <Button disabled={isSaving} onClick={() => setIsSkipping(true)}>
              Skipped
            </Button>
          </span>
        )}
        {canSnooze && (
          <MoreMenu
            label="More actions"
            actions={[
              { label: "Remind again in 10 minutes", onSelect: snooze },
            ]}
          />
        )}
        <button
          type="button"
          className="icon-button dose-toggle"
          aria-label={`Details of ${title}, ${formatTime(dose.dueAtUTC)}`}
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          <Icon name={isOpen ? "chevron-down" : "chevron-right"} />
        </button>
      </div>
      {error && <Notice>{error.message}</Notice>}
      {isOpen && (
        <DoseDetails
          api={api}
          path={path}
          dose={dose}
          now={now}
          canRecord={canRecord}
          reminders={reminders}
          onChanged={onChanged}
        />
      )}
      {isSkipping && (
        <ConfirmDialog
          title="Mark this dose as skipped?"
          confirmLabel="Mark as skipped"
          confirmKind="caution"
          isBusy={isSaving}
          onConfirm={() => record("skipped", "Marked as skipped.")}
          onCancel={() => setIsSkipping(false)}
        >
          <p>
            {title}, {amount}, {formatTime(dose.dueAtUTC)}. Your prescription
            and the other doses stay the same.
          </p>
        </ConfirmDialog>
      )}
    </li>
  );
}
