// A3: choose when a medicine counts as "low stock".
import Field from "../../shared/Field.jsx";
import { AMOUNT_PATTERN } from "../../shared/units.js";
import { useSave } from "../../shared/useSave.js";
import StockForm from "./StockForm.jsx";

export default function LowStockForm({ api, path, stock, onSaved, onCancel }) {
  const saving = useSave(api);

  async function saveWarning(fields) {
    const saved = await saving.save("PUT", path + "/inventory-settings", {
      expectedRevision: stock.revision,
      stockUnit: stock.unit,
      lowStockThreshold: fields.get("lowStockThreshold"),
    });
    if (saved) onSaved("Low stock warning saved.");
    return saved;
  }

  return (
    <StockForm
      title="Low stock warning"
      saving={saving}
      onSave={saveWarning}
      onCancel={onCancel}
    >
      <Field label={`Warn me when this much is left (${stock.unit})`}>
        <input
          name="lowStockThreshold"
          required
          inputMode="decimal"
          pattern={AMOUNT_PATTERN}
          defaultValue={stock.lowStockThreshold}
        />
      </Field>
    </StockForm>
  );
}
