// A2: all schedules of this patient.
import { pageLink } from "../../app/navigation.js";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { formatAmount } from "../../shared/units.js";
import { useList } from "../../shared/useList.js";
import { describeTimes, getScheduleState } from "./scheduleText.js";

export default function ScheduleList({ api, patientId, can }) {
  const path = `/patients/${patientId}/schedules`;
  const schedules = useList(api, can.read ? path : null);

  return (
    <div className="stack">
      <div className="page-head">
        <p className="small">
          When each medicine is taken, in Bangladesh time.
        </p>
        {can.plan && (
          <a
            className="button button-go"
            href={pageLink("prescriptions", "schedules", "new")}
          >
            <Icon name="plus" />
            Make a schedule
          </a>
        )}
      </div>

      {!can.read && <p className="text">You cannot view saved schedules.</p>}
      {schedules.error && (
        <LoadError error={schedules.error} onRetry={schedules.reload} />
      )}
      {schedules.isLoading && <LoadingRows label="Loading schedules" />}
      {can.read && !schedules.isLoading && !schedules.error && (
        <ScheduleRows rows={schedules.rows} />
      )}
      {schedules.hasMore && (
        <Button isBusy={schedules.isLoadingMore} onClick={schedules.loadMore}>
          Show more
        </Button>
      )}
    </div>
  );
}

function ScheduleRows({ rows }) {
  if (rows.length === 0) {
    return (
      <div className="empty">
        <p>No schedules yet. Make one from a confirmed prescription.</p>
      </div>
    );
  }
  return (
    <ul className="row-list">
      {rows.map(({ currentVersion: version, ...schedule }) => {
        const state = getScheduleState(schedule, version);
        const dose = formatAmount(version.doseQuantity, version.doseUnit);
        return (
          <li key={schedule.id}>
            <a href={pageLink("prescriptions", "schedules", schedule.id)}>
              <span className="row-text">
                <strong>{version.sourceSnapshot.medicineText}</strong>
                <span>
                  {dose}, {describeTimes(version)}
                </span>
              </span>
              <Badge tone={state.tone}>{state.label}</Badge>
              <Icon name="chevron-right" size={18} />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
