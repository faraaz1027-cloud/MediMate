// A2: one schedule. See it, change the rest of it, pause it or resume it.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import PageColumns from "../../shared/PageColumns.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { useMessage } from "../../shared/message.js";
import { formatAmount } from "../../shared/units.js";
import { useLoad } from "../../shared/useLoad.js";
import PauseDialog from "./PauseDialog.jsx";
import ResumeForm from "./ResumeForm.jsx";
import ScheduleForm from "./ScheduleForm.jsx";
import ScheduleHistory from "./ScheduleHistory.jsx";
import UpcomingDoses from "./UpcomingDoses.jsx";
import { describeTimes, getScheduleState, isFinished } from "./scheduleText.js";

export default function ScheduleDetails({ api, patientId, can, scheduleId }) {
  const path = `/patients/${patientId}/schedules/${scheduleId}`;
  const { data, error, isLoading, reload } = useLoad(api, path);
  const showMessage = useMessage();
  const [isChanging, setIsChanging] = useState(false);
  const [isPausing, setIsPausing] = useState(false);

  if (isLoading) return <LoadingRows label="Loading schedule" />;
  if (error) return <LoadError error={error} onRetry={reload} />;

  if (isChanging) {
    return (
      <ScheduleForm
        api={api}
        patientId={patientId}
        saved={data}
        onCancel={() => setIsChanging(false)}
        onSaved={() => {
          setIsChanging(false);
          reload();
        }}
      />
    );
  }

  const { schedule, version } = data;
  const state = getScheduleState(schedule, version);
  const isOver = isFinished(version);
  const isPaused = schedule.status === "paused";

  return (
    <div className="stack">
      <a className="text-link" href={pageLink("prescriptions", "schedules")}>
        <Icon name="chevron-left" size={18} />
        Schedules
      </a>
      <div className="title-and-badge">
        <h2 className="page-title">{version.sourceSnapshot.medicineText}</h2>
        <Badge tone={state.tone}>{state.label}</Badge>
      </div>

      <PageColumns
        side={
          <>
            {/* A new revision means that the doses have changed, so load them again. */}
            <UpcomingDoses
              key={"doses" + schedule.revision}
              api={api}
              path={path}
              isPaused={isPaused}
            />
            <ScheduleHistory
              key={"history" + schedule.revision}
              api={api}
              path={path}
            />
          </>
        }
      >
        <section className="card" aria-label="Schedule">
          <ScheduleFacts version={version} />
          <div className="button-row">
            {can.plan && (
              <Button onClick={() => setIsChanging(true)}>
                {isOver ? "Plan a new course" : "Change"}
              </Button>
            )}
            {can.pause && !isPaused && !isOver && (
              <Button kind="caution" onClick={() => setIsPausing(true)}>
                Pause
              </Button>
            )}
          </div>
        </section>

        {isPaused && !isOver && can.plan && (
          <ResumeForm
            api={api}
            path={path}
            saved={data}
            onResumed={() => {
              showMessage("Schedule resumed.");
              reload();
            }}
          />
        )}
      </PageColumns>

      {isPausing && (
        <PauseDialog
          api={api}
          path={path}
          saved={data}
          onCancel={() => setIsPausing(false)}
          onPaused={() => {
            setIsPausing(false);
            showMessage("Schedule paused.");
            reload();
          }}
        />
      )}
    </div>
  );
}

function ScheduleFacts({ version }) {
  const { sourceSnapshot: source } = version;
  return (
    <dl className="facts">
      <dt>Strength</dt>
      <dd>{source.strengthText || "Not written"}</dd>
      <dt>Each time</dt>
      <dd>{formatAmount(version.doseQuantity, version.doseUnit)}</dd>
      <dt>Times</dt>
      <dd className="starts-with-capital">{describeTimes(version)}</dd>
      <dt>Starts</dt>
      <dd>{formatDateTime(version.effectiveFromUTC)}</dd>
      <dt>Ends</dt>
      <dd>{formatDateTime(version.endAtUTC)}</dd>
      <dt>Prescribed</dt>
      <dd>
        {source.frequencyText}, {source.durationText}
      </dd>
    </dl>
  );
}
