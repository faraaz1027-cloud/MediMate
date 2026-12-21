// A1: the saved prescriptions. Archived ones stay behind their own filter.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import FilterChips from "../../shared/FilterChips.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { formatDate } from "../../shared/dates.js";
import { useList } from "../../shared/useList.js";
import PrescriptionStatus from "./PrescriptionStatus.jsx";

const statusOptions = [
  { value: "active", label: "In use" },
  { value: "archived", label: "Archived" },
];

export default function PrescriptionList({ api, patientId, can }) {
  const [status, setStatus] = useState("active");
  const path = `/patients/${patientId}/prescriptions?status=${status}`;
  const prescriptions = useList(api, can.read ? path : null);

  return (
    <div className="stack">
      <div className="page-head">
        {can.read && (
          <FilterChips
            label="Status"
            options={statusOptions}
            value={status}
            onChange={setStatus}
          />
        )}
        {can.edit && (
          <a
            className="button button-go"
            href={pageLink("prescriptions", "prescriptions", "add")}
          >
            <Icon name="plus" />
            Add prescription
          </a>
        )}
      </div>

      {!can.read && (
        <p className="text">You cannot view saved prescriptions.</p>
      )}
      {prescriptions.error && (
        <LoadError error={prescriptions.error} onRetry={prescriptions.reload} />
      )}
      {prescriptions.isLoading && <LoadingRows label="Loading prescriptions" />}
      {can.read && !prescriptions.isLoading && !prescriptions.error && (
        <PrescriptionRows rows={prescriptions.rows} status={status} />
      )}
      {prescriptions.hasMore && (
        <Button
          isBusy={prescriptions.isLoadingMore}
          onClick={prescriptions.loadMore}
        >
          Show more
        </Button>
      )}
    </div>
  );
}

function PrescriptionRows({ rows, status }) {
  if (rows.length === 0) {
    return (
      <div className="empty">
        <p>
          {status === "active"
            ? "No prescriptions yet. Add one from a photo, or type it yourself."
            : "Nothing is archived."}
        </p>
      </div>
    );
  }
  return (
    <ul className="row-list">
      {rows.map((row) => (
        <li key={row.id}>
          <a href={pageLink("prescriptions", "prescriptions", row.id)}>
            <span className="row-text">
              <strong>{row.title || "Untitled prescription"}</strong>
              <span>Added {formatDate(row.createdAt)}</span>
            </span>
            <PrescriptionStatus prescription={row} />
            <Icon name="chevron-right" size={18} />
          </a>
        </li>
      ))}
    </ul>
  );
}
