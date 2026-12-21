// C2 Doses: what to take on a day, and what happened. Owner: Sahir.
// Everything for one day is on this page. It opens on today, or on the day in
// the address:
//   #/today/doses
//   #/today/doses/2026-12-15
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import FilterChips from "../../shared/FilterChips.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import PageColumns from "../../shared/PageColumns.jsx";
import { TIME_ZONE, getToday } from "../../shared/dates.js";
import { useList } from "../../shared/useList.js";
import { useLoad } from "../../shared/useLoad.js";
import { useRefresh } from "../../shared/useRefresh.js";
import DayPicker from "./DayPicker.jsx";
import DaySummary from "./DaySummary.jsx";
import DoseGroups from "./DoseGroups.jsx";
import NextSteps from "./NextSteps.jsx";
import ReminderSettings from "./ReminderSettings.jsx";

const DOSES_PER_PAGE = 100;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const stateOptions = [
  { value: "", label: "All" },
  { value: "pending", label: "Not recorded" },
  { value: "taken", label: "Taken" },
  { value: "skipped", label: "Skipped" },
  { value: "cancelled", label: "Cancelled" },
];

export default function DosesPage({
  api,
  patientId,
  permissions,
  isOwner,
  detail,
}) {
  const base = `/patients/${patientId}`;
  const canRead = permissions.includes("dose.read");
  const canRecord = permissions.includes("dose.record");
  const [day, setDay] = useState(() =>
    DAY_PATTERN.test(detail) ? detail : getToday(),
  );
  const [state, setState] = useState("");

  const query = new URLSearchParams({
    limit: DOSES_PER_PAGE,
    date: day,
    timezone: TIME_ZONE,
  });
  if (state) query.set("state", state);
  // The list loads again by itself when the day or the filter changes.
  const doses = useList(api, canRead ? `${base}/doses?${query}` : null);
  const reminders = useLoad(
    api,
    canRead ? base + "/dose-reminder-settings" : null,
  );
  useRefresh(doses.reload, doses.rows.length > DOSES_PER_PAGE);

  return (
    // The doses on the left. What to do next and the reminders on the right.
    <PageColumns
      side={
        <>
          <NextSteps
            api={api}
            patientId={patientId}
            permissions={permissions}
          />
          {canRead && (
            <ReminderSettings
              api={api}
              base={base}
              reminders={reminders}
              canChange={isOwner && canRecord}
            />
          )}
        </>
      }
    >
      {!canRead && (
        <p className="text">You cannot view the doses of this patient.</p>
      )}
      {canRead && (
        <section className="stack" aria-label="Doses">
          <div className="day-bar">
            <DayPicker day={day} onChange={setDay} />
            <FilterChips
              label="Status"
              options={stateOptions}
              value={state}
              onChange={setState}
            />
          </div>
          {doses.isLoading && <LoadingRows label="Loading doses" />}
          {doses.error && (
            <LoadError error={doses.error} onRetry={doses.reload} />
          )}
          {doses.meta && (
            <>
              <DaySummary summary={doses.meta.summary} />
              <DoseGroups
                api={api}
                base={base}
                doses={doses.rows}
                now={doses.meta.serverNow}
                canRecord={canRecord}
                reminders={isOwner ? reminders.data : null}
                onChanged={doses.reload}
              />
            </>
          )}
          {doses.hasMore && (
            <Button isBusy={doses.isLoadingMore} onClick={doses.loadMore}>
              Show more
            </Button>
          )}
        </section>
      )}
    </PageColumns>
  );
}
