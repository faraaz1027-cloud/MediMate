// B2: the saved label, one section at a time, in the exact words of the FDA.
import { useState } from "react";
import ConfirmDialog from "../../shared/ConfirmDialog.jsx";
import ExternalLink from "../../shared/ExternalLink.jsx";
import Icon from "../../shared/Icon.jsx";
import MoreMenu from "../../shared/MoreMenu.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatDate, formatFdaDate } from "../../shared/dates.js";
import { useMessage } from "../../shared/message.js";
import { dailyMedLink } from "../../shared/sourceLinks.js";
import { useSave } from "../../shared/useSave.js";
import LabelText from "./LabelText.jsx";
import { describeLabel, groupBySection } from "./labelSections.js";

export default function SavedLabel({
  api,
  path,
  medicine,
  card,
  canEdit,
  onChange,
  onRemoved,
}) {
  const showMessage = useMessage();
  const { save, isSaving, error } = useSave(api);
  const [isRemoving, setIsRemoving] = useState(false);

  async function removeLabel() {
    const saved = await save("PUT", path + "/information-card", {
      selectedLabelId: null,
      expectedRevision: card.revision,
      expectedCabinetRevision: medicine.revision,
    });
    setIsRemoving(false);
    if (!saved) return;
    showMessage("Label removed. Your note is still here.");
    onRemoved();
  }

  const label = card.source.snapshot;
  // Very old test records have no details. Their text can still be read.
  const facts = label.metadata ? describeLabel(label) : null;

  return (
    <>
      <section className="card label-head" aria-label="Saved label">
        <div className="label-name">
          <h2 className="section-title">{facts?.name || "Saved label"}</h2>
          <p className="small">{facts?.genericName}</p>
        </div>
        <dl className="label-facts">
          <div>
            <dt>Made by</dt>
            <dd>{facts?.maker || "Not listed"}</dd>
          </div>
          <div>
            <dt>Label updated</dt>
            <dd>{formatFdaDate(label.effectiveTime)}</dd>
          </div>
          <div>
            <dt>Saved from openFDA</dt>
            <dd>{formatDate(card.source.retrievedAt)}</dd>
          </div>
        </dl>
        <div className="button-row">
          {label.setId && (
            <ExternalLink asButton href={dailyMedLink(label.setId)}>
              Read full label
            </ExternalLink>
          )}
          {canEdit && (
            <MoreMenu
              label="Label actions"
              actions={[
                { label: "Choose another label", onSelect: onChange },
                {
                  label: "Remove label",
                  isDelete: true,
                  onSelect: () => setIsRemoving(true),
                },
              ]}
            />
          )}
        </div>
      </section>
      {error && <Notice>{error.message}</Notice>}
      <LabelReader passages={card.selectedPassages} />
      <p className="small">
        A section that is missing here does not mean there is no risk. Read the
        full label, or ask a pharmacist.
      </p>
      {isRemoving && (
        <ConfirmDialog
          title="Remove this label?"
          confirmLabel="Remove label"
          isBusy={isSaving}
          onConfirm={removeLabel}
          onCancel={() => setIsRemoving(false)}
        >
          <p>Your note stays. You can choose a label again at any time.</p>
        </ConfirmDialog>
      )}
    </>
  );
}

function LabelReader({ passages }) {
  const sections = groupBySection(passages);
  const [openTitle, setOpenTitle] = useState(sections[0]?.title);
  const section = sections.find((one) => one.title === openTitle);
  if (!section) return null;

  return (
    <div className="label-reader">
      <nav className="label-sections" aria-label="Label sections">
        {sections.map(({ title, isSerious }) => (
          <button
            key={title}
            type="button"
            className={isSerious ? "is-serious" : undefined}
            aria-current={title === openTitle ? "true" : undefined}
            onClick={() => setOpenTitle(title)}
          >
            {isSerious && <Icon name="alert" size={18} />}
            {title}
          </button>
        ))}
      </nav>
      <section className="card" aria-label={section.title}>
        <h3
          className={
            section.isSerious ? "section-title is-serious" : "section-title"
          }
        >
          {section.isSerious && <Icon name="alert" size={22} />}
          {section.title}
        </h3>
        {section.isSerious && (
          <p className="small">
            The FDA puts these in a box at the top of the label.
          </p>
        )}
        {section.texts.map((text, index) => (
          <LabelText key={section.title + index} text={text} />
        ))}
      </section>
    </div>
  );
}
