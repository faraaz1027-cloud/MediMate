// A3: count a medicine for the first time.
// The server keeps the settings and the count apart, so this saves twice.
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { AMOUNT_PATTERN, UNITS } from "../../shared/units.js";
import { useSave } from "../../shared/useSave.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";

export default function FirstCountForm({
  api,
  path,
  stock,
  onSaved,
  onReload,
}) {
  const { save, isSaving, error, getFailure } = useSave(api);
  const isGeneralError = error && error.fields?.length === 0;

  async function saveCount(event) {
    const fields = new FormData(event.currentTarget);
    const unit = fields.get("stockUnit");
    const settings = await save("PUT", path + "/inventory-settings", {
      expectedRevision: stock.revision,
      stockUnit: unit,
      lowStockThreshold: fields.get("lowStockThreshold"),
    });
    if (!settings) return getFailure();

    const count = await save("POST", path + "/stock-transactions", {
      expectedRevision: settings.revision,
      reason: "opening",
      unit,
      delta: fields.get("delta"),
    });
    if (!count) {
      // The settings are saved, so the record has changed. Load it again.
      onReload();
      return getFailure();
    }
    onSaved("Count saved.");
    return undefined;
  }

  return (
    <section className="card" aria-label="First count">
      <div>
        <h3 className="section-title">How much do you have now?</h3>
        <p className="small">
          After this, each dose you record as taken is subtracted.
        </p>
      </div>
      <ValidatedForm className="form" onSubmit={saveCount}>
        <div className="field-pair">
          <Field label="Amount now">
            <input
              name="delta"
              required
              inputMode="decimal"
              pattern={AMOUNT_PATTERN}
            />
          </Field>
          <Field label="Unit">
            <select name="stockUnit" required defaultValue={stock.unit || ""}>
              <option value="">Choose</option>
              {UNITS.map((unit) => (
                <option key={unit}>{unit}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Warn me when this much is left">
          <input
            name="lowStockThreshold"
            required
            inputMode="decimal"
            pattern={AMOUNT_PATTERN}
            defaultValue={stock.lowStockThreshold ?? ""}
          />
        </Field>
        {isGeneralError && <Notice>{error.message}</Notice>}
        <div>
          <Button kind="save" icon="check" type="submit" isBusy={isSaving}>
            Save count
          </Button>
        </div>
      </ValidatedForm>
    </section>
  );
}
