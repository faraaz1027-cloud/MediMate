// A1: the medicines of one version, to read only.
import { describeDose, getMedicineTitle } from "./medicineLines.js";

export default function MedicineLines({ lines }) {
  return (
    <ul className="line-list">
      {lines.map((line) => (
        <li key={line.lineNumber}>
          <strong>{getMedicineTitle(line)}</strong>
          <span>{describeDose(line)}</span>
          <span className="small">{line.instructionsText}</span>
        </li>
      ))}
    </ul>
  );
}
