// A2: the first part of the schedule form. The person chooses a confirmed
// prescription, and then one medicine on it.
import { pageLink } from "../../app/navigation.js";
import Field from "../../shared/Field.jsx";
import LoadError from "../../shared/LoadError.jsx";
import AddToCabinet from "../cabinet/AddToCabinet.jsx";
import { getCabinetName } from "../cabinet/medicineNames.js";

// `prescription` is the loaded one, and `lines` are its medicines. `line` is the
// chosen one. `cabinet` is only needed when the line has no link to a medicine
// in the cabinet yet. `addToCabinet` is null when the person may not add one.
export default function ChooseMedicine({
  prescriptions,
  prescriptionId,
  onChoosePrescription,
  prescription,
  lines,
  line,
  onChooseLine,
  needsCabinetItem,
  cabinet,
  cabinetItemId,
  onChooseCabinetItem,
  addToCabinet,
}) {
  const needsButton =
    needsCabinetItem && !cabinetItemId && addToCabinet && cabinet.data;
  return (
    <section className="card" aria-label="Medicine">
      <h3 className="section-title">Medicine</h3>
      <div className="field-pair">
        <Field label="Prescription">
          <Choice
            value={prescriptionId}
            onChange={onChoosePrescription}
            items={prescriptions}
            getName={(one) => one.title || "Untitled prescription"}
          />
        </Field>
        <Field label="Medicine on the prescription">
          <Choice
            name="prescriptionInstructionId"
            disabled={lines.length === 0}
            value={line?.id || ""}
            onChange={onChooseLine}
            items={lines}
            getName={(one) => one.medicineText}
          />
        </Field>
      </div>
      {prescription.error && (
        <LoadError error={prescription.error} onRetry={prescription.reload} />
      )}
      {needsCabinetItem && (
        <Field
          label="The same medicine in my cabinet"
          hint="Compare the name and strength yourself."
        >
          <Choice
            name="cabinetItemId"
            value={cabinetItemId}
            onChange={onChooseCabinetItem}
            items={cabinet.data || []}
            getName={getCabinetName}
          />
        </Field>
      )}
      {needsButton && (
        <AddToCabinet
          {...addToCabinet}
          medicine={line}
          cabinetItems={cabinet.data}
        />
      )}
      {needsCabinetItem && !addToCabinet && cabinet.data?.length === 0 && (
        <p className="text">
          Your cabinet is empty.{" "}
          <a
            className="text-link"
            href={pageLink("medicines", "cabinet", "add")}
          >
            Add the medicine first
          </a>
        </p>
      )}
    </section>
  );
}

// A list to choose one item from. An error finds it by its `name`.
function Choice({ items, getName, onChange, ...props }) {
  return (
    <select
      {...props}
      required
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">Choose</option>
      {items.map((item) => (
        <option key={item.id} value={item.id}>
          {getName(item)}
        </option>
      ))}
    </select>
  );
}
