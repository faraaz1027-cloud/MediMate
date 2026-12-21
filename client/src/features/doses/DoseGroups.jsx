// C2: the doses of one day in three groups. What needs an answer comes first.
import DoseRow from "./DoseRow.jsx";

export default function DoseGroups({ doses, now, ...rowDetails }) {
  if (doses.length === 0) {
    return (
      <div className="empty">
        <p>No doses to show. They appear here after you make a schedule.</p>
      </div>
    );
  }

  // Saved times all have the same form, so they can be compared as text.
  const isDue = (dose) => dose.dueAtUTC <= now;
  const open = doses.filter((dose) => dose.state === "pending");
  const groups = [
    { title: "Time to record", doses: open.filter(isDue) },
    { title: "Later", doses: open.filter((dose) => !isDue(dose)) },
    { title: "Done", doses: doses.filter((dose) => dose.state !== "pending") },
  ];

  return groups
    .filter((group) => group.doses.length > 0)
    .map((group) => (
      <section key={group.title} className="stack" aria-label={group.title}>
        <h2 className="section-title">{group.title}</h2>
        <ul className="dose-list">
          {group.doses.map((dose) => (
            <DoseRow
              key={dose.id}
              dose={dose}
              isDue={isDue(dose)}
              now={now}
              {...rowDetails}
            />
          ))}
        </ul>
      </section>
    ));
}
