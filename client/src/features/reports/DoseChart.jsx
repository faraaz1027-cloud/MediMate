// C4: one bar for each result, with its number. The numbers appear only here.
const bars = [
  { key: "taken", label: "Taken" },
  { key: "skipped", label: "Skipped" },
  { key: "overdueUnconfirmed", label: "Not confirmed" },
  { key: "pending", label: "Waiting" },
];

export default function DoseChart({ counts }) {
  if (counts.scheduled === 0) {
    return <p className="text">There are no doses in these dates.</p>;
  }
  const highest = Math.max(...bars.map((bar) => counts[bar.key]));
  const summary = bars.map((bar) => `${bar.label} ${counts[bar.key]}`);

  return (
    <>
      <div
        className="dose-chart"
        role="img"
        aria-label={`Doses: ${summary.join(", ")}`}
      >
        {bars.map(({ key, label }) => (
          <div key={key} className={`bar bar-${key}`} aria-hidden="true">
            <span>{label}</span>
            <span className="bar-track">
              <span
                className="bar-fill"
                style={{ width: `${(counts[key] / highest) * 100}%` }}
              />
            </span>
            <strong>{counts[key]}</strong>
          </div>
        ))}
      </div>
      {counts.cancelled > 0 && (
        <p className="small">{counts.cancelled} cancelled, not counted</p>
      )}
    </>
  );
}
