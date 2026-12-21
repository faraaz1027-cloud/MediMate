// B3: the newest three checks, without repeats. The server picks them.
import { pageLink } from "../../app/navigation.js";
import Badge from "../../shared/Badge.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import { formatDate } from "../../shared/dates.js";
import { useLoad } from "../../shared/useLoad.js";
import { listMedicineTitles } from "../cabinet/medicineNames.js";
import { results } from "./results.js";

export default function RecentChecks({ api, base, openCheckId, onOpen }) {
  // Opening a new check loads this list again.
  const path = `${base}/ingredient-reviews?view=recent`;
  const { data, error, reload } = useLoad(api, path, openCheckId);

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data || data.reviews.length === 0) return null;

  return (
    <section className="stack" aria-label="Recent checks">
      <div className="page-head">
        <h2 className="section-title">Recent checks</h2>
        <a
          className="text-link"
          href={pageLink("medicines", "ingredient-check", "all")}
        >
          See all checks
        </a>
      </div>
      <ul className="history-list">
        {data.reviews.map((check) => (
          <li key={check.id}>
            <a
              href={pageLink("medicines", "ingredient-check", check.id)}
              aria-current={check.id === openCheckId ? "true" : undefined}
              onClick={onOpen}
            >
              <span className="row-text">
                <span>
                  <Badge tone={results[check.result].tone}>
                    {results[check.result].label}
                  </Badge>
                </span>
                <span>{listMedicineTitles(check.medicineNames)}</span>
              </span>
              <span className="small">{formatDate(check.createdAt)}</span>
              <Icon name="chevron-right" size={18} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
