// A3: correct the count after counting again. The person enters what is really
// there, and the app works out the difference that the server needs.
import { useState } from "react";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { AMOUNT_PATTERN, formatAmount } from "../../shared/units.js";
import { useSave } from "../../shared/useSave.js";
import StockForm from "./StockForm.jsx";
import { NOTE_MAX_LENGTH } from "./limits.js";

const DECIMALS = 6;

export default function CorrectCountForm({
  api,
  path,
  stock,
  onSaved,
  onCancel,
}) {
  const saving = useSave(api);
  const [isSame, setIsSame] = useState(false);

  async function saveCorrection(fields) {
    const difference = subtract(fields.get("delta"), stock.balance);
    setIsSame(difference === "0");
    if (difference === "0") return null;

    const saved = await saving.save("POST", path + "/stock-transactions", {
      expectedRevision: stock.revision,
      reason: "correction",
      unit: stock.unit,
      delta: difference,
      note: fields.get("note"),
    });
    if (saved) onSaved("Count corrected.");
    return saved;
  }

  return (
    <StockForm
      title="Correct the count"
      saving={saving}
      onSave={saveCorrection}
      onCancel={onCancel}
    >
      <Field
        label={`Amount you have now (${stock.unit})`}
        hint={`The app has ${formatAmount(stock.balance, stock.unit)}.`}
      >
        <input
          name="delta"
          required
          inputMode="decimal"
          pattern={AMOUNT_PATTERN}
        />
      </Field>
      <Field label="Why is it different?">
        <input
          name="note"
          required
          maxLength={NOTE_MAX_LENGTH}
          placeholder="One tablet was lost"
        />
      </Field>
      {isSame && (
        <Notice tone="warning">
          This is the same as the count in the app.
        </Notice>
      )}
    </StockForm>
  );
}

// 0.3 - 0.1 is not exactly 0.2 on a computer. Rounding removes that error.
function subtract(newAmount, oldAmount) {
  const difference = Number(newAmount) - Number(oldAmount);
  return String(Number(difference.toFixed(DECIMALS)));
}
