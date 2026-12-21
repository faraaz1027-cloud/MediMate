// C4 Reports: how the doses went, notes for the doctor, and a PDF to take along.
// Owner: Sahir. Everything on this page is about the dates at the top.
import { useState } from "react";
import DateTimeFields from "../../shared/DateTimeFields.jsx";
import Help from "../../shared/Help.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { TIME_ZONE } from "../../shared/dates.js";
import { useLoad } from "../../shared/useLoad.js";
import DoseChart from "./DoseChart.jsx";
import HealthNotes from "./HealthNotes.jsx";
import SavedReports from "./SavedReports.jsx";
import { checkDates, getFirstDates, toUtcRange } from "./reportDates.js";

export default function ReportsPage({ api, patientId, permissions }) {
  const base = `/patients/${patientId}`;
  const canRead = permissions.includes("report.read");
  const canWrite = permissions.includes("report.write");
  const [dates, setDates] = useState(getFirstDates);

  const range = toUtcRange(dates);
  const problem = checkDates(range);
  const isReady = canRead && range && !problem;
  const query = new URLSearchParams({ ...range, timezone: TIME_ZONE });
  // Both load again by themselves when the dates change.
  const counts = useLoad(api, isReady ? `${base}/analytics?${query}` : null);

  if (!canRead) {
    return <p className="text">You cannot view the reports of this patient.</p>;
  }
  return (
    <div className="stack">
      <section className="card date-range" aria-label="Dates">
        <DateTimeFields
          label="From"
          value={dates.from}
          onChange={(from) => setDates({ ...dates, from })}
        />
        <DateTimeFields
          label="To"
          value={dates.to}
          onChange={(to) => setDates({ ...dates, to })}
        />
      </section>
      {problem && <Notice tone="warning">{problem}</Notice>}
      <div className="report-columns">
        <section className="card" aria-label="Doses in these dates">
          <div className="title-and-badge">
            <h2 className="section-title">Doses in these dates</h2>
            {counts.data && (
              <Help label="What these words mean">
                <p>
                  <strong>Not confirmed:</strong> nobody recorded the dose
                  within {counts.data.delayMinutes} minutes. This does not mean
                  that it was skipped.
                </p>
                <p>
                  <strong>Waiting:</strong> the time has not come yet, or has
                  only just passed.
                </p>
              </Help>
            )}
          </div>
          {counts.isLoading && <LoadingRows label="Loading doses" rows={2} />}
          {counts.error && (
            <LoadError error={counts.error} onRetry={counts.reload} />
          )}
          {!isReady && <p className="small">Choose both dates first.</p>}
          {counts.data && <DoseChart counts={counts.data} />}
        </section>
        <SavedReports api={api} base={base} range={isReady ? range : null} />
      </div>
      {isReady && (
        <HealthNotes
          api={api}
          base={base}
          query={String(query)}
          canWrite={canWrite}
        />
      )}
    </div>
  );
}
