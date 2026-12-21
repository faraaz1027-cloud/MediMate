// B1: change the strength, form or status of a medicine.
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { useSave } from "../../shared/useSave.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";
import {
  FORM_MAX_LENGTH,
  NAME_MAX_LENGTH,
  REASON_MAX_LENGTH,
  STRENGTH_MAX_LENGTH,
} from "./limits.js";

export default function EditMedicine({
  api,
  path,
  medicine,
  onCancel,
  onSaved,
}) {
  const { save, isSaving, error } = useSave(api);
  // A name from RxNorm is fixed. A name the person typed can be corrected.
  const isOwnName = medicine.entryType === "manual";

  async function saveChanges(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const saved = await save("PATCH", path, {
      expectedRevision: medicine.revision,
      strengthText: fields.get("strengthText").trim(),
      form: fields.get("form").trim(),
      usageStatus: fields.get("usageStatus"),
      reason: fields.get("reason").trim(),
      ...(isOwnName && { displayName: fields.get("displayName").trim() }),
    });
    if (saved) onSaved();
  }

  return (
    <section className="card" aria-label="Edit medicine">
      <ValidatedForm className="form" onSubmit={saveChanges}>
        {isOwnName && (
          <Field label="Medicine name">
            <input
              name="displayName"
              required
              maxLength={NAME_MAX_LENGTH}
              defaultValue={medicine.displayName}
            />
          </Field>
        )}
        <Field label="Strength">
          <input
            name="strengthText"
            maxLength={STRENGTH_MAX_LENGTH}
            defaultValue={medicine.strengthText}
          />
        </Field>
        <Field label="Form">
          <input
            name="form"
            maxLength={FORM_MAX_LENGTH}
            defaultValue={medicine.form}
          />
        </Field>
        <Field label="Status">
          <select
            name="usageStatus"
            defaultValue={medicine.usageStatus || "active"}
          >
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="completed">Completed</option>
          </select>
        </Field>
        <Field label="Why are you changing it?">
          <input
            name="reason"
            required
            maxLength={REASON_MAX_LENGTH}
            placeholder="New package has another strength"
          />
        </Field>
        {error && <Notice>{error.message}</Notice>}
        <div className="button-row">
          <Button kind="save" icon="check" type="submit" isBusy={isSaving}>
            Save changes
          </Button>
          <Button disabled={isSaving} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </ValidatedForm>
    </section>
  );
}
