// C3: missed doses that still need someone, and below them the finished ones.
import { pageLink } from "../../app/navigation.js";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { readMedicineName } from "../cabinet/medicineNames.js";
import { statuses } from "./missedDoseText.js";

export default function MissedDoseList({ open, resolved, openId }) {
  return (
    <div className="stack">
      <Group
        title="To check"
        emptyText="No missed doses to check."
        list={open}
        openId={openId}
      />
      {resolved.rows.length > 0 && (
        <Group title="Resolved" list={resolved} openId={openId} />
      )}
    </div>
  );
}

function Group({ title, emptyText, list, openId }) {
  return (
    <section className="stack" aria-label={title}>
      <h2 className="section-title">{title}</h2>
      {list.isLoading && <LoadingRows label="Loading missed doses" />}
      {list.error && <LoadError error={list.error} onRetry={list.reload} />}
      {!list.isLoading && !list.error && list.rows.length === 0 && (
        <p className="text">{emptyText}</p>
      )}
      {list.rows.length > 0 && (
        <ul className="row-list">
          {list.rows.map((missedDose) => {
            const status = statuses[missedDose.status];
            return (
              <li key={missedDose.id}>
                <a
                  href={pageLink("today", "missed-doses", missedDose.id)}
                  aria-current={missedDose.id === openId ? "true" : undefined}
                >
                  <span className="row-text">
                    <strong>
                      {readMedicineName(missedDose.medicineText).title}
                    </strong>
                    <span>{formatDateTime(missedDose.dueAtUTC)}</span>
                  </span>
                  <Badge tone={status.tone}>{status.label}</Badge>
                  <Icon name="chevron-right" size={18} />
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {list.hasMore && (
        <Button isBusy={list.isLoadingMore} onClick={list.loadMore}>
          Show more
        </Button>
      )}
    </section>
  );
}
