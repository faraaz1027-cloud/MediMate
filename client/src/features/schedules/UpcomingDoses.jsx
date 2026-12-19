// A2: the planned doses of the next seven days.
import Button from "../../shared/Button.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { useList } from "../../shared/useList.js";
import DoseDays from "./DoseDays.jsx";

export default function UpcomingDoses({ api, path, isPaused }) {
  const doses = useList(api, path + "/occurrences?view=upcoming&limit=100");

  return (
    <section className="card" aria-label="Next 7 days">
      <h3 className="section-title">Next 7 days</h3>
      {doses.isLoading && <LoadingRows label="Loading doses" rows={2} />}
      {doses.error && <LoadError error={doses.error} onRetry={doses.reload} />}
      {!doses.isLoading && !doses.error && doses.rows.length === 0 && (
        <p className="text">
          {isPaused ? "No doses while this is paused." : "No doses planned."}
        </p>
      )}
      {doses.rows.length > 0 && (
        <DoseDays times={doses.rows.map((dose) => dose.dueAtUTC)} />
      )}
      {doses.hasMore && (
        <Button isBusy={doses.isLoadingMore} onClick={doses.loadMore}>
          Show more
        </Button>
      )}
    </section>
  );
}
