// B1: add a medicine that is not in the RxNorm list.
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { useSave } from "../../shared/useSave.js";
import { useShowOnScreen } from "../../shared/useShowOnScreen.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";
import {
  FORM_MAX_LENGTH,
  NAME_MAX_LENGTH,
  STRENGTH_MAX_LENGTH,
} from "./limits.js";

export default function ManualMedicine({ api, addPath, onAdded }) {
  const box = useShowOnScreen();
  const { save, isSaving, error } = useSave(api);

  async function addMedicine(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = fields.get("displayName").trim();
    const strength = fields.get("strengthText").trim();
    const form = fields.get("form").trim();
    const added = await save("POST", addPath, {
      entryType: "manual",
      displayName: name,
      ...(strength && { strengthText: strength }),
      ...(form && { form }),
    });
    if (added) onAdded(added);
  }

  return (
    <section className="card" aria-label="Add it yourself" ref={box}>
      <div>
        <h3 className="section-title">Add it yourself</h3>
        <p className="small">
          Copy the details from your package. Medicines you type have no label
          or ingredient list.
        </p>
      </div>
      <ValidatedForm className="form" onSubmit={addMedicine}>
        <Field label="Medicine name">
          <input name="displayName" required maxLength={NAME_MAX_LENGTH} />
        </Field>
        <Field label="Strength (optional)">
          <input
            name="strengthText"
            maxLength={STRENGTH_MAX_LENGTH}
            placeholder="500 mg"
          />
        </Field>
        <Field label="Form (optional)">
          <input name="form" maxLength={FORM_MAX_LENGTH} placeholder="Tablet" />
        </Field>
        {error && <Notice>{error.message}</Notice>}
        <Button kind="save" icon="check" type="submit" isBusy={isSaving}>
          Add to cabinet
        </Button>
      </ValidatedForm>
    </section>
  );
}
