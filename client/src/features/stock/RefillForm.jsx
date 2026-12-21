// A3: add the medicine that was bought.
import Field from "../../shared/Field.jsx";
import { AMOUNT_PATTERN } from "../../shared/units.js";
import { useSave } from "../../shared/useSave.js";
import StockForm from "./StockForm.jsx";
import { NOTE_MAX_LENGTH } from "./limits.js";

export default function RefillForm({ api, path, stock, onSaved, onCancel }) {
  const saving = useSave(api);

  async function saveRefill(fields) {
    const saved = await saving.save("POST", path + "/stock-transactions", {
      expectedRevision: stock.revision,
      reason: "refill",
      unit: stock.unit,
      delta: fields.get("delta"),
      note: fields.get("note"),
    });
    if (saved) onSaved("Refill saved.");
    return saved;
  }

  return (
    <StockForm
      title="Record a refill"
      saving={saving}
      onSave={saveRefill}
      onCancel={onCancel}
    >
      <Field label={`Amount added (${stock.unit})`}>
        <input
          name="delta"
          required
          inputMode="decimal"
          pattern={AMOUNT_PATTERN}
        />
      </Field>
      <Field label="Note (optional)">
        <input name="note" maxLength={NOTE_MAX_LENGTH} />
      </Field>
    </StockForm>
  );
}
