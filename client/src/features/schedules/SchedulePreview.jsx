// A2: every dose of the plan, before anything is saved.
import Button from "../../shared/Button.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { formatAmount } from "../../shared/units.js";
import DoseDays from "./DoseDays.jsx";

export default function SchedulePreview({
  preview,
  medicineName,
  error,
  isSaving,
  onConfirm,
  onBack,
}) {
  const { input, occurrences, occurrenceCount } = preview;
  // The server also sends general notes. Only this one is about the person's
  // own choices: the number of doses a day differs from the prescription.
  const timingWarning = preview.warnings.find((warning) =>
    warning.startsWith("Check timing: "),
  );

  return (
    <section className="card narrow" aria-label="Check the plan">
      <div>
        <h3 className="section-title">Check the plan</h3>
        <p className="small">Nothing is saved until you confirm.</p>
      </div>
      {timingWarning && (
        <Notice tone="warning" title="Check the times">
          {timingWarning.replace("Check timing: ", "").replace(/^t/, "T")}
        </Notice>
      )}
      <dl className="facts">
        <dt>Medicine</dt>
        <dd>{medicineName}</dd>
        <dt>Each time</dt>
        <dd>{formatAmount(input.doseQuantity, input.doseUnit)}</dd>
        <dt>Total</dt>
        <dd>{occurrenceCount === 1 ? "1 dose" : `${occurrenceCount} doses`}</dd>
        <dt>First dose</dt>
        <dd>{formatDateTime(occurrences[0])}</dd>
        <dt>Last dose</dt>
        <dd>{formatDateTime(occurrences.at(-1))}</dd>
      </dl>
      <DoseDays times={occurrences} />
      {error && <Notice>{error.message}</Notice>}
      <div className="button-row">
        <Button kind="save" icon="check" isBusy={isSaving} onClick={onConfirm}>
          Confirm schedule
        </Button>
        <Button disabled={isSaving} onClick={onBack}>
          Go back
        </Button>
      </div>
    </section>
  );
}
