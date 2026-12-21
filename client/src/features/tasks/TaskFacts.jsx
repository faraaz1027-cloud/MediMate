// C1: what a task is about: the description, the person, the time and links.
import { pageLink } from "../../app/navigation.js";
import { formatDateTime } from "../../shared/dates.js";
import MapCredit from "../pharmacies/MapCredit.jsx";
import PlaceDetails from "../pharmacies/PlaceDetails.jsx";
import { describeSeen } from "./taskText.js";

export default function TaskFacts({ task }) {
  const { missedDose } = task;
  const isActive = task.status === "open" || task.status === "accepted";
  // All automatic tasks are saved with the same formal sentence.
  const description = task.followupId
    ? "Nobody recorded this dose. Check on the patient, then save the result."
    : task.description;
  const time = missedDose ? missedDose.dueAtUTC : task.dueAtUTC;

  return (
    <>
      {description && <p className="text keep-lines">{description}</p>}
      <dl className="facts">
        <dt>Assigned to</dt>
        <dd>{task.assigneeName}</dd>
        {time && (
          <>
            <dt>{missedDose ? "Dose time" : "Due"}</dt>
            <dd>{formatDateTime(time)}</dd>
          </>
        )}
      </dl>
      {isActive && <p className="small">{describeSeen(task)}</p>}
      {task.refillListId && (
        <a className="text-link" href={pageLink("refills", "lists")}>
          See the refill lists
        </a>
      )}
    </>
  );
}

// The pharmacy that was chosen when someone asked to collect a refill.
export function CollectionPlace({ pharmacy }) {
  return (
    <section className="card" aria-label="Where to collect">
      <h3 className="section-title">Where to collect</h3>
      <p className="text">{pharmacy.name}</p>
      <PlaceDetails place={pharmacy} />
      <p className="small">Call first to ask if the medicine is there.</p>
      <MapCredit retrievedAt={pharmacy.retrievedAt} />
    </section>
  );
}
