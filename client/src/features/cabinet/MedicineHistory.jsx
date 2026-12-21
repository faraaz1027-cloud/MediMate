// B1: earlier versions of a medicine. Closed until someone asks for it, and
// only loaded then.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { useList } from "../../shared/useList.js";

export default function MedicineHistory({ api, path, isOpenAtStart = false }) {
  const [isOpen, setIsOpen] = useState(isOpenAtStart);
  const history = useList(api, isOpen ? path : null);

  return (
    <section className="stack" aria-label="History">
      <Button
        kind="quiet"
        icon={isOpen ? "chevron-down" : "chevron-right"}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? "Hide history" : "View history"}
      </Button>
      {history.error && (
        <LoadError error={history.error} onRetry={history.reload} />
      )}
      {history.isLoading && <LoadingRows label="Loading history" />}
      {isOpen && !history.isLoading && !history.error && (
        <HistoryRows rows={history.rows} />
      )}
      {isOpen && history.hasMore && (
        <Button isBusy={history.isLoadingMore} onClick={history.loadMore}>
          Show more
        </Button>
      )}
    </section>
  );
}

function HistoryRows({ rows }) {
  if (rows.length === 0) return <p className="small">No changes yet.</p>;
  return (
    <ul className="plain-list">
      {rows.map(({ id, reason, createdAt, snapshot }) => {
        const isActive = snapshot.status === "active";
        const status = isActive
          ? snapshot.usageStatus || "active"
          : snapshot.status;
        const details = [snapshot.strengthText, snapshot.form, status];
        return (
          <li key={id}>
            <strong>{reason}</strong>
            <span className="small">
              {details.filter(Boolean).join(", ")}. {formatDateTime(createdAt)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
