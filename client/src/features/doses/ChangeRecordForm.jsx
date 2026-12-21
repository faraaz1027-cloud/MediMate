// C2: correct a dose that was recorded wrongly. The first record stays in the
// history, together with the reason.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { useMessage } from "../../shared/message.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";
import { useDoseChange } from "./useDoseChange.js";

const REASON_MAX_LENGTH = 500;

const answers = [
  { state: "taken", label: "It was taken" },
  { state: "skipped", label: "It was skipped" },
  { state: "pending", label: "I do not know yet" },
];

export default function ChangeRecordForm({
  api,
  path,
  dose,
  onCancel,
  onSaved,
}) {
  const { change, isSaving, error } = useDoseChange(api, path, dose);
  const showMessage = useMessage();
  const [newState, setNewState] = useState("");
  const [reason, setReason] = useState("");

  async function saveChange() {
    const saved = await change("/corrections", { newState, reason });
    if (!saved) return;
    showMessage("Record changed.");
    onSaved();
  }

  return (
    <ValidatedForm className="form" onSubmit={saveChange}>
      <fieldset className="choices">
        <legend className="field-label">What actually happened?</legend>
        {answers
          .filter((answer) => answer.state !== dose.state)
          .map((answer) => (
            <label key={answer.state} className="check-field">
              <input
                type="radio"
                name="newState"
                required
                checked={newState === answer.state}
                onChange={() => setNewState(answer.state)}
              />
              <span>{answer.label}</span>
            </label>
          ))}
      </fieldset>
      <Field label="Why?">
        <input
          name="reason"
          required
          maxLength={REASON_MAX_LENGTH}
          value={reason}
          placeholder="I pressed the wrong button"
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      {error && <Notice>{error.message}</Notice>}
      <div className="button-row">
        <Button kind="save" icon="check" type="submit" isBusy={isSaving}>
          Save change
        </Button>
        <Button disabled={isSaving} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </ValidatedForm>
  );
}
