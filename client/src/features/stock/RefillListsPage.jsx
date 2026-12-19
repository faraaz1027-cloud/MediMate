// A3 Refill lists: what to buy. Owner: Sadat.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import FilterChips from "../../shared/FilterChips.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { useMessage } from "../../shared/message.js";
import { useList } from "../../shared/useList.js";
import { useSave } from "../../shared/useSave.js";
import RefillList from "./RefillList.jsx";

const statusOptions = [
  { value: "open", label: "To buy" },
  { value: "completed", label: "Finished" },
];

export default function RefillListsPage({ api, patientId, permissions }) {
  const base = `/patients/${patientId}`;
  const canRead = permissions.includes("stock.read");
  const canEdit = permissions.includes("stock.write");
  const canAssign = canEdit && permissions.includes("task.write");
  const showMessage = useMessage();
  const { save, isSaving, error } = useSave(api);
  const [status, setStatus] = useState("open");
  const lists = useList(
    api,
    canRead ? `${base}/refill-lists?status=${status}` : null,
  );

  async function createFromLowStock() {
    const path = base + "/refill-lists";
    const saved = await save("POST", path, { fromLowStock: true });
    if (!saved) return;
    showMessage("Refill list created.");
    setStatus("open");
    lists.reload();
  }

  function showFinished() {
    showMessage("List finished. Add what you bought to the stock.", {
      label: "Go to stock",
      href: pageLink("refills", "stock"),
    });
    lists.reload();
  }

  if (!canRead) {
    return <p className="text">You cannot view refill lists.</p>;
  }
  return (
    <div className="stack">
      <div className="page-head">
        <FilterChips
          label="Status"
          options={statusOptions}
          value={status}
          onChange={setStatus}
        />
        {canEdit && (
          <Button
            kind="go"
            icon="plus"
            isBusy={isSaving}
            onClick={createFromLowStock}
          >
            New list from low stock
          </Button>
        )}
      </div>
      {error && (
        <Notice tone="warning">
          {error.code === "LOW_STOCK_LIST_UNAVAILABLE"
            ? "No medicine is low right now, so there is nothing to add to a list."
            : error.message}
        </Notice>
      )}
      {lists.error && <LoadError error={lists.error} onRetry={lists.reload} />}
      {lists.isLoading && <LoadingRows label="Loading lists" />}
      {!lists.isLoading && !lists.error && lists.rows.length === 0 && (
        <div className="empty">
          <p>
            {status === "open"
              ? "Nothing to buy. Make a list when a medicine runs low."
              : "No finished lists yet."}
          </p>
        </div>
      )}
      <div className="card-grid">
        {lists.rows.map((list) => (
          <RefillList
            key={list.id}
            api={api}
            base={base}
            savedList={list}
            canEdit={canEdit}
            canAssign={canAssign}
            onFinished={showFinished}
          />
        ))}
      </div>
      {lists.hasMore && (
        <Button isBusy={lists.isLoadingMore} onClick={lists.loadMore}>
          Show more
        </Button>
      )}
    </div>
  );
}
