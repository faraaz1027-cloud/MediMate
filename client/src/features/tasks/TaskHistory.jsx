// C1: what happened to a task, newest first. The text of a note is shown only
// once, in the list of notes. The history shows the text that a note had before.
import Button from "../../shared/Button.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { useList } from "../../shared/useList.js";
import { describeEvent } from "./taskText.js";

const EVENTS_PER_PAGE = 5;

export default function TaskHistory({ api, path }) {
  const events = useList(api, `${path}/history?limit=${EVENTS_PER_PAGE}`);
  return (
    <section className="card" aria-label="History">
      <h3 className="section-title">History</h3>
      {events.isLoading && <LoadingRows label="Loading history" rows={2} />}
      {events.error && (
        <LoadError error={events.error} onRetry={events.reload} />
      )}
      <ol className="timeline">
        {events.rows.map((event) => (
          <li key={event.id}>
            <span>{describeEvent(event)}</span>
            {event.previousText && (
              <span className="small">Before: “{event.previousText}”</span>
            )}
            <span className="small">{formatDateTime(event.occurredAt)}</span>
          </li>
        ))}
      </ol>
      {events.hasMore && (
        <Button
          kind="quiet"
          isBusy={events.isLoadingMore}
          onClick={events.loadMore}
        >
          Show more
        </Button>
      )}
    </section>
  );
}
