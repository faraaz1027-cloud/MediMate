// A3: how much of one medicine to buy.
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import { AMOUNT_PATTERN } from "../../shared/units.js";

export default function BuyAmountForm({ item, isSaving, onSave, onCancel }) {
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        // An empty field removes the amount.
        onSave(fields.get("requestedQuantity") || null);
      }}
    >
      <Field label={`Amount to buy (${item.unit})`}>
        <input
          name="requestedQuantity"
          inputMode="decimal"
          pattern={AMOUNT_PATTERN}
          defaultValue={item.requestedQuantity || ""}
        />
      </Field>
      <div className="button-row">
        <Button type="submit" isBusy={isSaving}>
          Save amount
        </Button>
        <Button kind="quiet" disabled={isSaving} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
