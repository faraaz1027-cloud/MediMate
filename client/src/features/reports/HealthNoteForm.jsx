// C4: the form for a new health note, and for changing one. `note` is the saved
// note, or nothing for a new one.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import DateTimeFields from "../../shared/DateTimeFields.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { fromUtc, getToday, toUtc } from "../../shared/dates.js";
import { useSave } from "../../shared/useSave.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";

// The server checks the same limits in server/features/reports/rules.js.
const NOTE_MAX_LENGTH = 2000;
const REASON_MAX_LENGTH = 500;

export default function HealthNoteForm({ api, path, note, onSaved, onCancel }) {
  const { save, isSaving, error, getFailure } = useSave(api);
  const [text, setText] = useState(note?.text || "");
  const [moment, setMoment] = useState(() => fromUtc(Date.now()));
  const [reason, setReason] = useState("");
  const isNew = !note;

  async function saveNote() {
    const saved = isNew
      ? await save("POST", path, { text, recordedAt: toUtc(moment) })
      : await save("PATCH", `${path}/${note.id}`, {
          expectedRevision: note.revision,
          text,
          reason,
        });
    if (!saved) return getFailure();
    onSaved();
    return undefined;
  }

  return (
    <ValidatedForm className="form" onSubmit={saveNote}>
      <Field label="Note">
        <textarea
          name="text"
          required
          maxLength={NOTE_MAX_LENGTH}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      {isNew ? (
        <DateTimeFields
          label="Note"
          name="recordedAt"
          max={getToday()}
          value={moment}
          onChange={setMoment}
        />
      ) : (
        <Field label="Why did you change it?">
          <input
            name="reason"
            required
            maxLength={REASON_MAX_LENGTH}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
      )}
      {error && <Notice>{error.message}</Notice>}
      <div className="button-row">
        <Button kind="save" icon="check" type="submit" isBusy={isSaving}>
          Save note
        </Button>
        <Button disabled={isSaving} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </ValidatedForm>
  );
}
