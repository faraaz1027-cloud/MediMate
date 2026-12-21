// A2: pause now or later. Shows which doses stop before anything is saved.
import { useEffect, useState } from "react";
import ConfirmDialog from "../../shared/ConfirmDialog.jsx";
import DateTimeFields from "../../shared/DateTimeFields.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatDateTime, toUtc } from "../../shared/dates.js";
import { useSave } from "../../shared/useSave.js";
import DoseDays from "./DoseDays.jsx";

export default function PauseDialog({ api, path, saved, onCancel, onPaused }) {
  const { schedule, version } = saved;
  const { save, isSaving, error } = useSave(api);
  const { planned, loadError } = usePlannedDoses(api, path);
  const [openedAt] = useState(() => new Date().toISOString());
  const [isLater, setIsLater] = useState(false);
  const [moment, setMoment] = useState({ date: "", time: "" });

  // Saved times all have the same form, so they can be compared as text.
  const pauseAt = isLater ? toUtc(moment) : openedAt;
  const isInCourse = pauseAt >= openedAt && pauseAt < version.endAtUTC;
  const stopping = (planned || []).filter((time) => time >= pauseAt);

  async function pause() {
    const answer = await save("POST", path + "/pause", {
      expectedRevision: schedule.revision,
      // Without a time, the server pauses at the moment it gets the request.
      ...(isLater && { effectiveFromUTC: pauseAt }),
    });
    if (answer) onPaused();
  }

  return (
    <ConfirmDialog
      title="Pause this schedule?"
      confirmLabel="Pause schedule"
      confirmKind="caution"
      isBusy={isSaving}
      isDisabled={!planned || !isInCourse}
      onConfirm={pause}
      onCancel={onCancel}
    >
      <div className="dialog-body">
        <label className="check-field">
          <input
            type="radio"
            name="when"
            checked={!isLater}
            onChange={() => setIsLater(false)}
          />
          <span>Now</span>
        </label>
        <label className="check-field">
          <input
            type="radio"
            name="when"
            checked={isLater}
            onChange={() => setIsLater(true)}
          />
          <span>From a later time</span>
        </label>
        {isLater && (
          <DateTimeFields
            label="Pause"
            name="effectiveFromUTC"
            value={moment}
            onChange={setMoment}
          />
        )}
        {pauseAt && !isInCourse && (
          <Notice tone="warning">
            Choose a time from now until the course ends on{" "}
            {formatDateTime(version.endAtUTC)}.
          </Notice>
        )}
        {loadError && <Notice>{loadError.message}</Notice>}
        {planned && pauseAt && isInCourse && (
          <>
            <p>
              {stopping.length === 1
                ? "1 dose stops."
                : `${stopping.length} doses stop.`}{" "}
              Doses before this and doses you recorded stay as they are.
            </p>
            <DoseDays times={stopping} />
          </>
        )}
        {error && <Notice>{error.message}</Notice>}
      </div>
    </ConfirmDialog>
  );
}

// Loads the times of all doses that are still planned, page after page.
function usePlannedDoses(api, path) {
  const [planned, setPlanned] = useState(null);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const options = {
      signal: controller.signal,
      isCurrent: () => !controller.signal.aborted,
    };

    async function loadAll() {
      const times = [];
      let cursor = "";
      do {
        const query = new URLSearchParams({ view: "history", limit: "100" });
        if (cursor) query.set("cursor", cursor);
        const { data, meta } = await api(
          `${path}/occurrences?${query}`,
          options,
        );
        const pending = data.filter((dose) => dose.state === "pending");
        times.push(...pending.map((dose) => dose.dueAtUTC));
        cursor = meta.nextCursor;
      } while (cursor);
      return times;
    }

    loadAll()
      .then((times) => {
        if (options.isCurrent()) setPlanned(times);
      })
      .catch((error) => {
        if (options.isCurrent()) setLoadError(error);
      });
    return () => controller.abort();
  }, [api, path]);

  return { planned, loadError };
}
