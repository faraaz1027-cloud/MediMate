// A1, step 2: check or type the details. Used for a new prescription and for a
// saved draft. Each medicine is a card that can be closed.
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import ShowMore from "../../shared/ShowMore.jsx";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";
import ImagePreview from "./ImagePreview.jsx";
import MedicineCard from "./MedicineCard.jsx";
import {
  CORRECTIONS_MAX_LENGTH,
  MEDICINES_MAX,
  TITLE_MAX_LENGTH,
} from "./limits.js";
import { createLine, getOpenPoints, toRequestLine } from "./medicineLines.js";
import { nextLineNumber } from "./prescriptionOcr.js";

// `start` is { lines, source, file, notice }.
// `record` is the saved prescription with its draft, or null for a new one.
// `onSaved` receives the server's answer and whether to go to the next step.
export default function DetailsForm({
  api,
  patientId,
  can,
  start,
  record = null,
  onSaved,
  onReload,
}) {
  const { save, isSaving, error, getFailure } = useSave(api);
  const pressedButton = useRef("");
  const [title, setTitle] = useState("");
  const [lines, setLines] = useState(start.lines);
  const [corrections, setCorrections] = useState(
    record?.draftVersion.reviewCorrections || "",
  );
  // The first medicine that still needs something is open. The rest are closed.
  const [openNumbers, setOpenNumbers] = useState(() => {
    const first = start.lines.find((line) => getOpenPoints(line).length > 0);
    return first ? [first.lineNumber] : [];
  });
  const cabinet = useLoad(
    api,
    can.seeCabinet
      ? `/patients/${patientId}/cabinet-items?status=active&limit=100`
      : null,
  );

  function changeLine(lineNumber, field, value) {
    setLines((old) =>
      old.map((line) =>
        line.lineNumber === lineNumber ? { ...line, [field]: value } : line,
      ),
    );
  }

  // A medicine from the cabinet button: link it, and load the cabinet again so
  // that the list shows it.
  function linkMedicine(lineNumber, medicine) {
    changeLine(lineNumber, "cabinetItemId", medicine.id);
    cabinet.reload();
  }

  function addLine() {
    // A number is never used for two different medicines, not even in different
    // versions. Otherwise, comparing two versions would mix them up.
    const lineNumber = nextLineNumber(
      lines,
      record?.currentVersion?.instructions || [],
      record?.draftVersion.instructions || [],
    );
    setLines([...lines, createLine(lineNumber)]);
    setOpenNumbers([lineNumber]);
  }

  function toggleCard(lineNumber) {
    setOpenNumbers((old) =>
      old.includes(lineNumber)
        ? old.filter((number) => number !== lineNumber)
        : [...old, lineNumber],
    );
  }

  // The browser cannot point to a wrong field inside a closed card. So both
  // buttons open those cards just before the form is checked.
  function prepareToSave(event) {
    const button = event.currentTarget;
    pressedButton.current = button.value;
    const numbers = [...button.form.elements]
      .filter((field) => {
        const isBlank = field.required && !field.value.trim();
        return isBlank || !field.validity.valid;
      })
      .map((field) => Number(field.closest("[data-line]")?.dataset.line));
    flushSync(() => setOpenNumbers((old) => [...old, ...numbers]));
  }

  async function saveDetails() {
    const path = `/patients/${patientId}/prescriptions`;
    const content = {
      instructions: lines.map(toRequestLine),
      ...(start.source && { source: start.source }),
    };
    const saved = record
      ? await save(
          "PATCH",
          `${path}/${record.prescription.id}/versions/${record.draftVersion.id}`,
          {
            ...content,
            expectedRevision: record.draftVersion.revision,
            reviewCorrections: corrections,
          },
        )
      : await save("POST", path, { ...content, title: title.trim() });
    if (saved) {
      onSaved(saved, pressedButton.current === "continue");
      return undefined;
    }
    setOpenNumbers(lines.map((line) => line.lineNumber));
    return getFailure();
  }

  // Errors about one field are shown by ValidatedForm, at that field.
  const isGeneralError = error && error.fields?.length === 0;
  const canReload = error?.status === 409 && onReload;

  return (
    <div className={start.file ? "form-and-side" : undefined}>
      <ValidatedForm className="form" onSubmit={saveDetails}>
        {start.notice && (
          <Notice tone={start.notice.tone} title={start.notice.title}>
            {start.notice.text}
          </Notice>
        )}
        {start.source?.ocrText && (
          <ShowMore label="Show the text that was read" openLabel="Hide text">
            <blockquote className="quote">{start.source.ocrText}</blockquote>
          </ShowMore>
        )}
        {!record && (
          <Field label="Prescription title">
            <input
              name="title"
              required
              maxLength={TITLE_MAX_LENGTH}
              placeholder="Dr. Rahman, December"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>
        )}

        {lines.map((line, index) => (
          <MedicineCard
            key={line.lineNumber}
            line={line}
            index={index}
            isOpen={openNumbers.includes(line.lineNumber)}
            cabinetItems={cabinet.data || []}
            addToCabinet={
              can.addToCabinet && can.seeCabinet && !cabinet.isLoading
                ? {
                    api,
                    patientId,
                    onAdded: (medicine) =>
                      linkMedicine(line.lineNumber, medicine),
                  }
                : null
            }
            onToggle={() => toggleCard(line.lineNumber)}
            onChange={(field, value) =>
              changeLine(line.lineNumber, field, value)
            }
            onRemove={
              lines.length > 1
                ? () => setLines(lines.filter((one) => one !== line))
                : null
            }
          />
        ))}
        {lines.length < MEDICINES_MAX && (
          <Button kind="quiet" icon="plus" onClick={addLine}>
            Add another medicine
          </Button>
        )}

        {record && (
          <Field label="What did you correct? (optional)">
            <input
              name="reviewCorrections"
              maxLength={CORRECTIONS_MAX_LENGTH}
              value={corrections}
              onChange={(event) => setCorrections(event.target.value)}
            />
          </Field>
        )}

        {isGeneralError && (
          <Notice
            action={
              canReload && <Button onClick={onReload}>Load the latest</Button>
            }
          >
            {error.message}
          </Notice>
        )}
        <div className="sticky-actions">
          <Button
            type="submit"
            kind="go"
            value="continue"
            isBusy={isSaving}
            onClick={prepareToSave}
          >
            Continue
          </Button>
          <Button
            type="submit"
            value="draft"
            isBusy={isSaving}
            onClick={prepareToSave}
          >
            Save draft
          </Button>
        </div>
      </ValidatedForm>
      {start.file && <ImagePreview file={start.file} />}
    </div>
  );
}
