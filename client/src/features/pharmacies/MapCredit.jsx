// A4: OpenStreetMap requires its name and this link wherever its data is shown.
import { formatDateTime } from "../../shared/dates.js";

export default function MapCredit({ retrievedAt }) {
  return (
    <p className="fine-print">
      ©{" "}
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
      >
        OpenStreetMap contributors
      </a>
      , {formatDateTime(retrievedAt)}
    </p>
  );
}
