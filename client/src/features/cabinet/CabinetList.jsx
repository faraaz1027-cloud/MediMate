// B1: the medicines in the cabinet, with a search box and a status filter.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import FilterChips from "../../shared/FilterChips.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { useList } from "../../shared/useList.js";
import { describeCabinetItem, readMedicineName } from "./medicineNames.js";

const statusOptions = [
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "completed", label: "Completed" },
  { value: "archived", label: "Archived" },
];

export default function CabinetList({ api, patientId, canEdit }) {
  const [searchText, setSearchText] = useState("");
  const [status, setStatus] = useState("active");

  const query = new URLSearchParams({ status });
  if (searchText.trim()) query.set("q", searchText.trim());
  const medicines = useList(
    api,
    `/patients/${patientId}/cabinet-items?${query}`,
  );

  return (
    <div className="stack">
      <div className="toolbar">
        <label className="search-box">
          <Icon name="search" />
          <input
            type="search"
            aria-label="Search my cabinet"
            placeholder="Search my cabinet"
            maxLength={100}
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
          />
        </label>
        {canEdit && (
          <a
            className="button button-go"
            href={pageLink("medicines", "cabinet", "add")}
          >
            <Icon name="plus" />
            Add medicine
          </a>
        )}
      </div>

      <FilterChips
        label="Status"
        options={statusOptions}
        value={status}
        onChange={setStatus}
      />

      {medicines.error && (
        <LoadError error={medicines.error} onRetry={medicines.reload} />
      )}
      {medicines.isLoading && <LoadingRows label="Loading medicines" />}
      {!medicines.isLoading && !medicines.error && (
        <MedicineRows
          medicines={medicines.rows}
          isFiltered={Boolean(searchText.trim()) || status !== "active"}
        />
      )}
      {medicines.hasMore && (
        <Button isBusy={medicines.isLoadingMore} onClick={medicines.loadMore}>
          Show more
        </Button>
      )}
    </div>
  );
}

function MedicineRows({ medicines, isFiltered }) {
  if (medicines.length === 0) {
    return (
      <div className="empty">
        <p>
          {isFiltered
            ? "No medicines match this search."
            : "Your cabinet is empty. Add the first medicine to get started."}
        </p>
      </div>
    );
  }
  return (
    <ul className="row-list">
      {medicines.map((medicine) => {
        return (
          <li key={medicine.id}>
            <a href={pageLink("medicines", "cabinet", medicine.id)}>
              <span className="row-text">
                <strong>{readMedicineName(medicine.displayName).title}</strong>
                <span>{describeCabinetItem(medicine)}</span>
              </span>
              {medicine.entryType === "manual" && <Badge>Added by you</Badge>}
              <Icon name="chevron-right" size={18} />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
