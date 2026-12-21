// B1: the box beside the search results. The person compares the medicine with
// their package here, and can correct the strength and form before adding it.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import CheckField from "../../shared/CheckField.jsx";
import ExternalLink from "../../shared/ExternalLink.jsx";
import Field from "../../shared/Field.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { rxNavLink } from "../../shared/sourceLinks.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import { useShowOnScreen } from "../../shared/useShowOnScreen.js";
import { FORM_MAX_LENGTH, STRENGTH_MAX_LENGTH } from "./limits.js";
import { readMedicineName } from "./medicineNames.js";

export default function CheckMedicine({
  api,
  detailsPath,
  addPath,
  medicine,
  onAdded,
}) {
  const box = useShowOnScreen();
  const loaded = useLoad(api, detailsPath);
  const { title } = readMedicineName(medicine.displayName);

  return (
    <section className="card" aria-label="Check your package" ref={box}>
      <div>
        <p className="small">Check it against your package</p>
        <h3 className="section-title">{title}</h3>
        <p className="small">{medicine.displayName}</p>
      </div>
      <hr className="divider" />
      {loaded.isLoading && <LoadingRows label="Loading details" rows={2} />}
      {loaded.error && (
        <LoadError error={loaded.error} onRetry={loaded.reload} />
      )}
      {loaded.data && (
        <CheckForm
          api={api}
          addPath={addPath}
          medicine={medicine}
          details={loaded.data.details}
          onAdded={onAdded}
        />
      )}
    </section>
  );
}

function CheckForm({ api, addPath, medicine, details, onAdded }) {
  const { save, isSaving, error } = useSave(api);
  const [strength, setStrength] = useState(() =>
    joinValues(details?.strengths, STRENGTH_MAX_LENGTH),
  );
  const [form, setForm] = useState(() =>
    joinValues(details?.forms, FORM_MAX_LENGTH),
  );
  const [isChecked, setIsChecked] = useState(false);

  async function addMedicine(event) {
    event.preventDefault();
    const added = await save("POST", addPath, {
      entryType: "external",
      externalId: medicine.externalId,
      reviewed: true,
      ...(strength.trim() && { strengthText: strength.trim() }),
      ...(form.trim() && { form: form.trim() }),
    });
    if (added) onAdded(added);
  }

  return (
    <form className="form" onSubmit={addMedicine}>
      <dl className="facts">
        <dt>Ingredients</dt>
        <dd>{details?.ingredients.join(", ") || "Not listed"}</dd>
        <dt>Type</dt>
        <dd>{medicine.termType === "SBD" ? "Brand" : "Generic"}</dd>
        <dt>Source</dt>
        <dd>RxNorm, the US medicine list</dd>
      </dl>
      {!details && (
        <Notice tone="warning">
          RxNorm has no details for this medicine right now. Copy the strength
          and form from your package.
        </Notice>
      )}
      <Field label="Strength">
        <input
          value={strength}
          maxLength={STRENGTH_MAX_LENGTH}
          onChange={(event) => {
            setStrength(event.target.value);
            setIsChecked(false);
          }}
        />
      </Field>
      <Field label="Form">
        <input
          value={form}
          maxLength={FORM_MAX_LENGTH}
          onChange={(event) => {
            setForm(event.target.value);
            setIsChecked(false);
          }}
        />
      </Field>
      <CheckField checked={isChecked} onChange={setIsChecked}>
        This matches the name, strength and form on my package
      </CheckField>
      {error && <Notice>{error.message}</Notice>}
      <Button
        kind="save"
        icon="check"
        type="submit"
        isBusy={isSaving}
        disabled={!isChecked}
      >
        Add to cabinet
      </Button>
      <ExternalLink href={rxNavLink(medicine.externalId)}>
        View in RxNav
      </ExternalLink>
    </form>
  );
}

// RxNorm can list several strengths, one for each ingredient.
function joinValues(values, maxLength) {
  return (values || []).join("; ").slice(0, maxLength);
}
