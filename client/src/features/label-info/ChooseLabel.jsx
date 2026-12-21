// B2: find FDA labels for a medicine, check one against the package, save it.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import CheckField from "../../shared/CheckField.jsx";
import ExternalLink from "../../shared/ExternalLink.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatFdaDate } from "../../shared/dates.js";
import { useMessage } from "../../shared/message.js";
import { dailyMedLink } from "../../shared/sourceLinks.js";
import { useList } from "../../shared/useList.js";
import { useSave } from "../../shared/useSave.js";
import { useShowOnScreen } from "../../shared/useShowOnScreen.js";
import { describeLabel, getStart, groupBySection } from "./labelSections.js";

const PREVIEW_LENGTH = 300;
const getCandidates = (data) => data.candidates;

export default function ChooseLabel({
  api,
  path,
  medicine,
  card,
  onSaved,
  onCancel,
}) {
  const labels = useList(api, path + "/label-candidates", getCandidates);
  const [chosenId, setChosenId] = useState(null);

  if (labels.isLoading) return <LoadingRows label="Looking for labels" />;
  if (labels.error) {
    return <LoadError error={labels.error} onRetry={labels.reload} />;
  }
  if (labels.rows.length === 0 && !labels.hasMore) {
    return <NoLabels reason={labels.data.reason} />;
  }

  const chosen = labels.rows.find((label) => label.labelId === chosenId);
  return (
    <div className="pick-and-check">
      <section className="stack" aria-label="Labels">
        <div>
          <h2 className="section-title">Which label matches your package?</h2>
          <p className="small">
            Look for the maker’s name on the box or bottle.
          </p>
        </div>
        <div className="choice-list" role="radiogroup" aria-label="Labels">
          {labels.rows.map((label) => {
            const { name, maker } = describeLabel(label);
            return (
              <label className="choice" key={label.labelId}>
                <input
                  type="radio"
                  name="label"
                  checked={label.labelId === chosenId}
                  onChange={() => setChosenId(label.labelId)}
                />
                <span className="row-text">
                  <strong>{maker}</strong>
                  <span>
                    {name}, updated {formatFdaDate(label.effectiveTime)}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        <div className="button-row">
          {labels.hasMore && (
            <Button isBusy={labels.isLoadingMore} onClick={labels.loadMore}>
              Show more labels
            </Button>
          )}
          {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        </div>
      </section>
      {chosen && (
        <LabelPreview
          key={chosen.labelId}
          api={api}
          path={path + "/information-card"}
          label={chosen}
          medicine={medicine}
          card={card}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}

function NoLabels({ reason }) {
  if (reason === "unverified_identity") {
    return (
      <Notice
        tone="info"
        title="No label for this medicine"
        action={
          <a
            className="button button-secondary"
            href={pageLink("medicines", "cabinet", "add")}
          >
            Search for it
          </a>
        }
      >
        Labels only work for medicines chosen from the search list. You typed
        this one yourself.
      </Notice>
    );
  }
  return (
    <Notice tone="info" title="No matching US label">
      Check the leaflet in your package. You can still keep a note here.
    </Notice>
  );
}

function LabelPreview({ api, path, label, medicine, card, onSaved }) {
  const box = useShowOnScreen();
  const showMessage = useMessage();
  const { save, isSaving, error } = useSave(api);
  const [isChecked, setIsChecked] = useState(false);
  const { name, genericName, maker, route, packageCodes } =
    describeLabel(label);
  // "What it is for" helps people recognise the medicine. Use the first
  // section when the label does not have it.
  const sections = groupBySection(label.passages);
  const example =
    sections.find((section) => section.title === "What it is for") ||
    sections[0];

  async function saveLabel() {
    const saved = await save("PUT", path, {
      selectedLabelId: label.labelId,
      expectedRevision: card.revision,
      expectedCabinetRevision: medicine.revision,
      expectedContentHash: label.contentHash,
      applicabilityConfirmed: true,
    });
    if (!saved) return;
    showMessage("Label saved.");
    onSaved();
  }

  return (
    <section className="card" aria-label="Check this label" ref={box}>
      <div className="page-head">
        <div>
          <h3 className="section-title">{name}</h3>
          <p className="small">{genericName}</p>
        </div>
        <ExternalLink href={dailyMedLink(label.setId)}>
          Read full label
        </ExternalLink>
      </div>
      <hr className="divider" />
      <dl className="facts">
        <dt>Made by</dt>
        <dd>{maker}</dd>
        <dt>Taken</dt>
        <dd>{route}</dd>
        <dt>Updated</dt>
        <dd>{formatFdaDate(label.effectiveTime)}</dd>
        <dt>Package codes</dt>
        <dd>{packageCodes}</dd>
      </dl>
      <div className="quote">
        <strong>{example.title}</strong>
        <blockquote>{getStart(example.texts[0], PREVIEW_LENGTH)}</blockquote>
      </div>
      <CheckField checked={isChecked} onChange={setIsChecked}>
        This label matches the medicine, strength and maker on my package
      </CheckField>
      {error && <Notice>{error.message}</Notice>}
      <Button
        kind="save"
        icon="check"
        isBusy={isSaving}
        disabled={!isChecked}
        onClick={saveLabel}
      >
        Save label
      </Button>
    </section>
  );
}
