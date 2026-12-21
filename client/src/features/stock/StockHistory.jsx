// A3: every change of the count. Closed until someone asks for it.
import Button from "../../shared/Button.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import ShowMore from "../../shared/ShowMore.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { formatAmount } from "../../shared/units.js";
import { useList } from "../../shared/useList.js";

const reasonNames = {
  opening: "First count",
  refill: "Refill",
  correction: "Correction",
  dose_deduction: "Dose taken",
  dose_reversal: "Dose corrected",
};

export default function StockHistory({ api, path, isOpenAtStart = false }) {
  return (
    <ShowMore
      label="View history"
      openLabel="Hide history"
      isOpenAtStart={isOpenAtStart}
    >
      <HistoryRows api={api} path={path} />
    </ShowMore>
  );
}

function HistoryRows({ api, path }) {
  const history = useList(api, path + "/stock-transactions");

  if (history.isLoading) return <LoadingRows label="Loading history" />;
  return (
    <>
      {history.error && (
        <LoadError error={history.error} onRetry={history.reload} />
      )}
      {!history.error && history.rows.length === 0 && (
        <p className="small">No changes yet.</p>
      )}
      <ul className="plain-list">
        {history.rows.map((entry) => (
          <li key={entry.id}>
            <strong>
              {reasonNames[entry.reason]}: {formatChange(entry)}
            </strong>
            {entry.note && <span>{entry.note}</span>}
            <span className="small">
              {formatDateTime(entry.recordedAt)}, {entry.actorName}
            </span>
          </li>
        ))}
      </ul>
      {history.hasMore && (
        <Button isBusy={history.isLoadingMore} onClick={history.loadMore}>
          Show more
        </Button>
      )}
    </>
  );
}

// "+20 tablets". A minus is already part of the saved amount.
function formatChange({ delta, unit }) {
  const isLess = delta.startsWith("-");
  const amount = formatAmount(delta.replace("-", ""), unit);
  return (isLess ? "−" : "+") + amount;
}
