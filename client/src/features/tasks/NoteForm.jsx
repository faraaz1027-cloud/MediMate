// C1: the text box for a new note and for changing one.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import ValidatedForm from "../../shared/ValidatedForm.jsx";
import { NOTE_MAX_LENGTH } from "./limits.js";

export default function NoteForm({
  label,
  firstText = "",
  submitLabel,
  isSaving,
  onSave,
  onCancel,
}) {
  const [text, setText] = useState(firstText);
  return (
    <ValidatedForm className="form" onSubmit={() => onSave(text)}>
      <Field label={label}>
        <textarea
          name="text"
          required
          rows={3}
          maxLength={NOTE_MAX_LENGTH}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      <div className="button-row">
        <Button type="submit" isBusy={isSaving}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button kind="quiet" disabled={isSaving} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </ValidatedForm>
  );
}
