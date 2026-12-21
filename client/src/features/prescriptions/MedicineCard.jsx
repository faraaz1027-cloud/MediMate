// A1: one medicine in the form. Closed, it shows a summary in one line.
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import CheckField from "../../shared/CheckField.jsx";
import Field from "../../shared/Field.jsx";
import Icon from "../../shared/Icon.jsx";
import { AMOUNT_PATTERN, UNITS } from "../../shared/units.js";
import AddToCabinet from "../cabinet/AddToCabinet.jsx";
import { getCabinetName } from "../cabinet/medicineNames.js";
import {
  DETAIL_MAX_LENGTH,
  INSTRUCTIONS_MAX_LENGTH,
  NAME_MAX_LENGTH,
} from "./limits.js";
import {
  describeDose,
  getMedicineTitle,
  getOpenPoints,
} from "./medicineLines.js";

export default function MedicineCard({
  line,
  index,
  isOpen,
  cabinetItems,
  addToCabinet,
  onToggle,
  onChange,
  onRemove,
}) {
  const label = `Medicine ${index + 1}`;
  const isReady = getOpenPoints(line).length === 0;

  return (
    <section
      className="medicine-card"
      aria-label={label}
      data-line={line.lineNumber}
    >
      <button
        type="button"
        className="medicine-card-head"
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        <Icon name={isOpen ? "chevron-down" : "chevron-right"} size={18} />
        <span className="row-text">
          <strong>{getMedicineTitle(line) || label}</strong>
          <span>{describeDose(line)}</span>
        </span>
        <Badge tone={isReady ? "good" : "warning"}>
          {isReady ? "Ready" : "To complete"}
        </Badge>
      </button>

      <div className="medicine-card-body" hidden={!isOpen}>
        <MedicineFields
          line={line}
          index={index}
          cabinetItems={cabinetItems}
          onChange={onChange}
        />
        {addToCabinet && !line.cabinetItemId && (
          <AddToCabinet
            {...addToCabinet}
            medicine={line}
            cabinetItems={cabinetItems}
          />
        )}
        <div className="medicine-card-foot">
          <CheckField
            checked={line.clarificationRequired}
            onChange={(isChecked) =>
              onChange("clarificationRequired", isChecked)
            }
          >
            I still need to check this medicine
          </CheckField>
          {onRemove && (
            <Button kind="quiet" icon="trash" onClick={onRemove}>
              Remove
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

function MedicineFields({ line, index, cabinetItems, onChange }) {
  // What every field in this card has in common. The names are the server's
  // names, so an error from the server finds the right field.
  const connect = (field) => ({
    name: `instructions.${index}.${field}`,
    value: line[field],
    onChange: (event) => onChange(field, event.target.value),
  });

  return (
    <div className="field-grid">
      <div className="field-wide">
        <Field label="Medicine name">
          <input
            {...connect("medicineText")}
            required
            maxLength={NAME_MAX_LENGTH}
          />
        </Field>
      </div>
      <Field label="Strength">
        <input
          {...connect("strengthText")}
          maxLength={DETAIL_MAX_LENGTH}
          placeholder="500 mg"
        />
      </Field>
      <Field label="Amount each time">
        <input
          {...connect("doseQuantity")}
          inputMode="decimal"
          pattern={AMOUNT_PATTERN}
          required={Boolean(line.doseUnit)}
          placeholder="1"
        />
      </Field>
      <Field label="Unit">
        <select {...connect("doseUnit")} required={Boolean(line.doseQuantity)}>
          <option value="">Choose</option>
          {UNITS.map((unit) => (
            <option key={unit}>{unit}</option>
          ))}
        </select>
      </Field>
      <Field label="How often">
        <input
          {...connect("frequencyText")}
          maxLength={DETAIL_MAX_LENGTH}
          placeholder="Twice daily"
        />
      </Field>
      <Field label="For how long">
        <input
          {...connect("durationText")}
          maxLength={DETAIL_MAX_LENGTH}
          placeholder="5 days"
        />
      </Field>
      <Field label="In my cabinet (optional)">
        <select {...connect("cabinetItemId")}>
          <CabinetOptions items={cabinetItems} chosenId={line.cabinetItemId} />
        </select>
      </Field>
      <div className="field-wide">
        <Field label="Instructions, as written">
          <textarea
            {...connect("instructionsText")}
            required
            rows={2}
            maxLength={INSTRUCTIONS_MAX_LENGTH}
            placeholder="Take 1 tablet twice daily after meals for 5 days"
          />
        </Field>
      </div>
    </div>
  );
}

function CabinetOptions({ items, chosenId }) {
  const isListed = items.some((item) => item.id === chosenId);
  return (
    <>
      <option value="">Not linked</option>
      {/* An archived medicine, or one that this person may not see. */}
      {chosenId && !isListed && (
        <option value={chosenId}>Linked medicine</option>
      )}
      {items.map((item) => (
        <option key={item.id} value={item.id}>
          {getCabinetName(item)}
        </option>
      ))}
    </>
  );
}
