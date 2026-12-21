// C2: how many doses of the day are done. The numbers are for the whole day,
// also when a filter hides some doses.
import Help from "../../shared/Help.jsx";

export default function DaySummary({ summary }) {
  const { taken, skipped, pending, cancelled } = summary;
  const total = taken + skipped + pending;
  if (total === 0 && cancelled === 0) return null;

  const details = [
    skipped && `${skipped} skipped`,
    pending && `${pending} not recorded`,
    cancelled && `${cancelled} cancelled`,
  ].filter(Boolean);

  return (
    <div className="day-summary">
      <p className="big-number">
        {taken} of {total} taken
      </p>
      {details.length > 0 && <p className="small">{details.join(", ")}</p>}
      <Help label="About these numbers">
        <p>
          A dose that nobody recorded is never counted as skipped. You can still
          record it later.
        </p>
        <p>
          A taken dose is subtracted from your stock when the stock uses the
          same unit.
        </p>
      </Help>
    </div>
  );
}
