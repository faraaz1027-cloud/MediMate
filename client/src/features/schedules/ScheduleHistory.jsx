// A2: every dose of this schedule, and its earlier versions. Both stay closed
// until someone asks for them.
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import ShowMore from "../../shared/ShowMore.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { formatAmount } from "../../shared/units.js";
import { useList } from "../../shared/useList.js";
import { describeTimes } from "./scheduleText.js";

export default function ScheduleHistory({ api, path }) {
  return (
    <>
      <ShowMore label="View all doses" openLabel="Hide all doses">
        <AllDoses api={api} path={path} />
      </ShowMore>
      <ShowMore label="View earlier versions" openLabel="Hide versions">
        <Versions api={api} path={path} />
      </ShowMore>
    </>
  );
}

function AllDoses({ api, path }) {
  const doses = useList(api, path + "/occurrences?view=history&limit=50");
  return (
    <HistoryList list={doses}>
      {doses.rows.map((dose) => {
        const state = getDoseState(dose);
        return (
          <li key={dose.id} className="history-row">
            <span>{formatDateTime(dose.dueAtUTC)}</span>
            <Badge tone={state.tone}>{state.label}</Badge>
          </li>
        );
      })}
    </HistoryList>
  );
}

function getDoseState(dose) {
  if (dose.state === "taken") return { label: "Taken", tone: "good" };
  if (dose.state === "skipped") return { label: "Skipped", tone: "warning" };
  if (dose.state === "cancelled") {
    const isPaused = dose.cancellationReason === "paused";
    return { label: isPaused ? "Paused" : "Replaced", tone: "info" };
  }
  const isPast = new Date(dose.dueAtUTC) < new Date();
  return isPast
    ? { label: "Not recorded", tone: "warning" }
    : { label: "Planned", tone: "info" };
}

function Versions({ api, path }) {
  const versions = useList(api, path + "/versions");
  return (
    <HistoryList list={versions}>
      {versions.rows.map((version) => (
        <li key={version.id}>
          <strong>Version {version.versionNumber}</strong>
          <span>
            {formatAmount(version.doseQuantity, version.doseUnit)},{" "}
            {describeTimes(version)}
          </span>
          <span className="small">
            From {formatDateTime(version.effectiveFromUTC)} to{" "}
            {formatDateTime(version.endAtUTC)}. Confirmed{" "}
            {formatDateTime(version.confirmedAt)}.
          </span>
        </li>
      ))}
    </HistoryList>
  );
}

function HistoryList({ list, children }) {
  if (list.isLoading) return <LoadingRows label="Loading history" />;
  return (
    <>
      {list.error && <LoadError error={list.error} onRetry={list.reload} />}
      <ul className="plain-list">{children}</ul>
      {list.hasMore && (
        <Button isBusy={list.isLoadingMore} onClick={list.loadMore}>
          Show more
        </Button>
      )}
    </>
  );
}
