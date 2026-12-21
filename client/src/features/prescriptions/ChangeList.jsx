// A1: the differences between two versions of a prescription.
import Badge from "../../shared/Badge.jsx";
import { getMedicineTitle } from "./medicineLines.js";

const fieldNames = {
  medicineText: "Name",
  instructionsText: "Instructions",
  strengthText: "Strength",
  doseQuantity: "Amount each time",
  doseUnit: "Unit",
  frequencyText: "How often",
  durationText: "For how long",
};

export default function ChangeList({ comparison }) {
  const { added, removed, changed } = comparison;
  if (added.length + removed.length + changed.length === 0) {
    return <p className="text">The medicines are the same.</p>;
  }
  return (
    <ul className="line-list">
      {added.map((line) => (
        <li key={line.lineNumber}>
          <strong>
            {getMedicineTitle(line)} <Badge tone="good">Added</Badge>
          </strong>
        </li>
      ))}
      {removed.map((line) => (
        <li key={line.lineNumber}>
          <strong>
            {getMedicineTitle(line)} <Badge tone="problem">Removed</Badge>
          </strong>
        </li>
      ))}
      {changed.map((line) => (
        <li key={line.lineNumber}>
          <strong>
            Medicine {line.lineNumber} <Badge tone="warning">Changed</Badge>
          </strong>
          {line.fields.map((change) => (
            <span key={change.field}>{describeChange(change)}</span>
          ))}
        </li>
      ))}
    </ul>
  );
}

function describeChange({ field, before, after }) {
  // These two hold a code and a yes or no, which mean nothing on their own.
  if (field === "cabinetItemId") return "The linked cabinet medicine";
  if (field === "clarificationRequired") return "Whether it was checked";
  return `${fieldNames[field]}: ${before || "empty"} → ${after || "empty"}`;
}
