// A1, step 3: read every medicine once more, tick it, and confirm.
// The server refuses the confirmation when one tick is missing.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import CheckField from "../../shared/CheckField.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import ChangeList from "./ChangeList.jsx";
import {
  describeDose,
  getMedicineTitle,
  getOpenPoints,
} from "./medicineLines.js";

export default function ConfirmDetails({
  api,
  patientId,
  record,
  detailsLink,
  onConfirmed,
  onReload,
}) {
  const { prescription, draftVersion, currentVersion } = record;
  const path = `/patients/${patientId}/prescriptions/${prescription.id}`;
  const { save, isSaving, error } = useSave(api);
  const [tickedNumbers, setTickedNumbers] = useState([]);
  // When this replaces a confirmed version, show what is different first.
  const comparison = useLoad(
    api,
    currentVersion
      ? `${path}/comparison?fromVersionId=${currentVersion.id}&toVersionId=${draftVersion.id}`
      : null,
    draftVersion.revision,
  );

  const lines = draftVersion.instructions;
  const unfinished = lines.filter((line) => getOpenPoints(line).length > 0);
  const isEverythingTicked = tickedNumbers.length === lines.length;
  const areChangesShown = !currentVersion || Boolean(comparison.data);

  function tick(lineNumber, isTicked) {
    setTickedNumbers((old) =>
      isTicked
        ? [...old, lineNumber]
        : old.filter((number) => number !== lineNumber),
    );
  }

  async function confirm(event) {
    event.preventDefault();
    const saved = await save(
      "POST",
      `${path}/versions/${draftVersion.id}/confirm`,
      {
        expectedRevision: draftVersion.revision,
        reviewed: isEverythingTicked,
        reviewedLineNumbers: tickedNumbers,
      },
    );
    if (saved) onConfirmed(saved);
  }

  const backLink = detailsLink && (
    <a className="button button-secondary" href={detailsLink}>
      Back to details
    </a>
  );

  if (unfinished.length > 0) {
    return (
      <Notice tone="warning" title="Not complete yet" action={backLink}>
        <ul className="plain-list">
          {unfinished.map((line) => (
            <li key={line.lineNumber}>
              {line.medicineText} still needs {getOpenPoints(line).join(", ")}.
            </li>
          ))}
        </ul>
      </Notice>
    );
  }
  return (
    <form className="form" onSubmit={confirm}>
      {currentVersion && (
        <section className="card" aria-label="What changes">
          <h3 className="section-title">What changes</h3>
          {comparison.isLoading && <LoadingRows label="Loading" rows={1} />}
          {comparison.error && (
            <LoadError error={comparison.error} onRetry={comparison.reload} />
          )}
          {comparison.data && <ChangeList comparison={comparison.data} />}
        </section>
      )}
      <section className="card" aria-label="Check each medicine">
        <h3 className="section-title">
          Tick each medicine that matches your prescription
        </h3>
        <div className="review-list">
          {lines.map((line) => (
            <CheckField
              key={line.lineNumber}
              checked={tickedNumbers.includes(line.lineNumber)}
              onChange={(isTicked) => tick(line.lineNumber, isTicked)}
            >
              <span className="review-line">
                <strong>{getMedicineTitle(line)}</strong>
                <span>{describeDose(line)}</span>
                <span className="small">{line.instructionsText}</span>
              </span>
            </CheckField>
          ))}
        </div>
      </section>
      {error && (
        <Notice
          action={
            error.status === 409 && (
              <Button onClick={onReload}>Load the latest</Button>
            )
          }
        >
          {error.message}
        </Notice>
      )}
      <div className="sticky-actions">
        <Button
          kind="save"
          icon="check"
          type="submit"
          isBusy={isSaving}
          disabled={!isEverythingTicked || !areChangesShown}
        >
          Confirm prescription
        </Button>
        {backLink}
      </div>
    </form>
  );
}
