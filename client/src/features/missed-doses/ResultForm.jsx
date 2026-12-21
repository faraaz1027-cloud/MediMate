// C3: the caregiver saves what came out of the check.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { useSave } from "../../shared/useSave.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";
import { resultOptions } from "./missedDoseText.js";

const NOTE_MAX_LENGTH = 2000;

export default function ResultForm({ api, path, missedDose, onSaved }) {
  const { save, isSaving, error, getFailure } = useSave(api);
  const [outcome, setOutcome] = useState("");
  const [note, setNote] = useState("");

  async function saveResult() {
    const saved = await save("POST", path + "/resolve", {
      expectedRevision: missedDose.revision,
      outcome,
      note,
    });
    if (!saved) return getFailure();
    onSaved();
    return undefined;
  }

  return (
    <ValidatedForm className="form form-below-line" onSubmit={saveResult}>
      <div>
        <h3 className="section-title">Result of the check</h3>
        <p className="small">
          Call or visit the patient first. This does not record the dose itself.
        </p>
      </div>
      <Field label="What happened?">
        <select
          name="outcome"
          required
          value={outcome}
          onChange={(event) => setOutcome(event.target.value)}
        >
          <option value="">Choose</option>
          {resultOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Note (optional)">
        <textarea
          name="note"
          maxLength={NOTE_MAX_LENGTH}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      {error && <Notice>{error.message}</Notice>}
      <div>
        <Button kind="save" icon="check" type="submit" isBusy={isSaving}>
          Save result
        </Button>
      </div>
    </ValidatedForm>
  );
}
