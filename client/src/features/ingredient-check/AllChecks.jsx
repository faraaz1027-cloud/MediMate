// B3: every saved check, 20 at a time, with a filter by result.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import FilterChips from "../../shared/FilterChips.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { useList } from "../../shared/useList.js";
import { listMedicineTitles } from "../cabinet/medicineNames.js";
import { results } from "./results.js";

const resultOptions = [
  { value: "", label: "All results" },
  ...Object.entries(results).map(([value, { label }]) => ({ value, label })),
];
const getReviews = (data) => data.reviews;

export default function AllChecks({ api, base }) {
  const [result, setResult] = useState("");
  const path = `${base}/ingredient-reviews${result && "?result=" + result}`;
  const checks = useList(api, path, getReviews);

  return (
    <div className="stack">
      <a className="text-link" href={pageLink("medicines", "ingredient-check")}>
        <Icon name="chevron-left" size={18} />
        Ingredient check
      </a>
      <h2 className="page-title">All checks</h2>
      <FilterChips
        label="Result"
        options={resultOptions}
        value={result}
        onChange={setResult}
      />
      {checks.error && (
        <LoadError error={checks.error} onRetry={checks.reload} />
      )}
      {checks.isLoading && <LoadingRows label="Loading checks" />}
      {!checks.isLoading && !checks.error && checks.rows.length === 0 && (
        <p className="text">No checks to show.</p>
      )}
      {checks.rows.length > 0 && (
        <ul className="row-list">
          {checks.rows.map((check) => (
            <li key={check.id}>
              <a href={pageLink("medicines", "ingredient-check", check.id)}>
                <span className="result-column">
                  <Badge tone={results[check.result].tone}>
                    {results[check.result].label}
                  </Badge>
                </span>
                <span className="row-text">
                  <strong>{listMedicineTitles(check.medicineNames)}</strong>
                  <span>
                    {formatDateTime(check.createdAt)},{" "}
                    {check.acknowledgedAt ? "reviewed" : "not reviewed"}
                  </span>
                </span>
                <Icon name="chevron-right" size={18} />
              </a>
            </li>
          ))}
        </ul>
      )}
      {checks.hasMore && (
        <Button isBusy={checks.isLoadingMore} onClick={checks.loadMore}>
          Show 20 more
        </Button>
      )}
    </div>
  );
}
