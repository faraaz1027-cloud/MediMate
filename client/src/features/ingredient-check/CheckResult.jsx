// B3: one finished check, with the shared ingredients and where they come from.
import { useState } from "react";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import ExternalLink from "../../shared/ExternalLink.jsx";
import Field from "../../shared/Field.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatDate, formatDateTime } from "../../shared/dates.js";
import { useMessage } from "../../shared/message.js";
import { dailyMedLink, rxNavLink } from "../../shared/sourceLinks.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import { useShowOnScreen } from "../../shared/useShowOnScreen.js";
import { readMedicineName } from "../cabinet/medicineNames.js";
import { joinNames, results } from "./results.js";

const NOTE_MAX_LENGTH = 2000;

function getTitle(medicine) {
  return readMedicineName(medicine.displayName).title;
}

export default function CheckResult({
  api,
  base,
  checkId,
  canEdit,
  onCheckAgain,
}) {
  const box = useShowOnScreen();
  const path = `${base}/ingredient-reviews/${checkId}`;
  const { data: check, error, isLoading, reload } = useLoad(api, path);

  if (isLoading || error) {
    return (
      <section className="card" aria-label="Result" ref={box}>
        {error ? (
          <LoadError error={error} onRetry={reload} />
        ) : (
          <LoadingRows label="Loading result" />
        )}
      </section>
    );
  }

  const medicines = check.ingredientSnapshots;
  const sharedIds = check.overlaps.map((ingredient) => ingredient.externalId);

  return (
    <section className="card" aria-label="Result">
      <ResultBanner check={check} />
      {check.itemsChanged && (
        <Notice
          tone="warning"
          action={
            canEdit && (
              <Button
                onClick={() =>
                  onCheckAgain(medicines.map((one) => one.cabinetItemId))
                }
              >
                Check again
              </Button>
            )
          }
        >
          A medicine changed after this check.
        </Notice>
      )}
      <ul className="compare-list">
        {medicines.map((medicine) => (
          <li key={medicine.cabinetItemId}>
            <strong>{getTitle(medicine)}</strong>
            <span className="badge-row">
              {medicine.ingredients.map(({ externalId, displayName }) => (
                <Badge
                  key={externalId}
                  tone={sharedIds.includes(externalId) ? "problem" : "info"}
                >
                  {displayName}
                </Badge>
              ))}
              {medicine.ingredients.length === 0 && (
                <Badge tone="warning">No confirmed ingredients</Badge>
              )}
            </span>
          </li>
        ))}
      </ul>
      <Evidence check={check} />
      <ReviewNote
        api={api}
        path={path + "/acknowledge"}
        check={check}
        canEdit={canEdit}
        onSaved={reload}
      />
      <p className="small">
        Checked {formatDateTime(check.createdAt)}. This checks ingredients only.
        It is not a full interaction or safety check.
      </p>
    </section>
  );
}

function ResultBanner({ check }) {
  const { tone, label } = results[check.result];
  const medicines = check.ingredientSnapshots;
  const unknown = medicines.filter((medicine) => medicine.reason).map(getTitle);

  // An incomplete check can still find a shared ingredient. Say both.
  const sharedText = check.overlaps
    .map((ingredient) => {
      const names = medicines
        .filter((one) => ingredient.cabinetItemIds.includes(one.cabinetItemId))
        .map(getTitle);
      return `${joinNames(names)} contain ${ingredient.displayName}.`;
    })
    .join(" ");

  return (
    <Notice tone={tone} title={label}>
      {sharedText && (
        <p className="text">
          {sharedText} Ask a doctor or pharmacist before taking them together.
        </p>
      )}
      {unknown.length > 0 && (
        <p className="text">
          {joinNames(unknown)} {unknown.length === 1 ? "has" : "have"} no
          confirmed ingredient list, so this check is not complete.
        </p>
      )}
      {!sharedText && unknown.length === 0 && (
        <p className="text">
          No shared ingredient was found. This does not mean they are safe
          together.
        </p>
      )}
    </Notice>
  );
}

// Closed at first, because labels can be very long.
function Evidence({ check }) {
  const [isOpen, setIsOpen] = useState(false);
  const titles = new Map(
    check.ingredientSnapshots.map((medicine) => [
      medicine.cabinetItemId,
      getTitle(medicine),
    ]),
  );

  return (
    <div className="stack">
      <Button
        kind="quiet"
        icon={isOpen ? "chevron-down" : "chevron-right"}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? "Hide sources" : "Show sources"}
      </Button>
      {isOpen && (
        <ul className="plain-list">
          {check.evidenceRefs.map((evidence, index) => (
            <li key={index}>
              <strong>{titles.get(evidence.cabinetItemId)}</strong>
              <EvidenceSource evidence={evidence} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EvidenceSource({ evidence }) {
  const { kind, source } = evidence;
  if (kind === "label_unavailable") {
    return <span className="small">No label is saved for this medicine.</span>;
  }
  const savedOn = formatDate(source.retrievedAt);
  if (kind === "ingredient_identity") {
    return (
      <span className="small">
        Ingredients from RxNorm, saved {savedOn}.{" "}
        <ExternalLink href={rxNavLink(source.externalId)}>
          View in RxNav
        </ExternalLink>
      </span>
    );
  }
  return (
    <span className="small">
      FDA label, saved {savedOn}.{" "}
      {source.setId && (
        <ExternalLink href={dailyMedLink(source.setId)}>
          Read full label
        </ExternalLink>
      )}
    </span>
  );
}

function ReviewNote({ api, path, check, canEdit, onSaved }) {
  const showMessage = useMessage();
  const { save, isSaving, error } = useSave(api);
  const [note, setNote] = useState("");

  if (check.acknowledgedAt) {
    return (
      <div>
        <Badge tone="good">Reviewed {formatDate(check.acknowledgedAt)}</Badge>
        {check.note && <p className="text">{check.note}</p>}
      </div>
    );
  }
  if (!canEdit) return null;

  async function saveReview(event) {
    event.preventDefault();
    const saved = await save("POST", path, {
      expectedRevision: check.revision,
      note,
    });
    if (!saved) return;
    showMessage("Marked as reviewed.");
    onSaved();
  }

  return (
    <form className="form" onSubmit={saveReview}>
      <Field label="Note (optional)">
        <input
          value={note}
          maxLength={NOTE_MAX_LENGTH}
          placeholder="Asked the pharmacist"
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      {error && <Notice>{error.message}</Notice>}
      <Button kind="save" icon="check" type="submit" isBusy={isSaving}>
        Mark as reviewed
      </Button>
    </form>
  );
}
