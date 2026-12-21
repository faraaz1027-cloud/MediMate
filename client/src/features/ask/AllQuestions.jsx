// B4: every saved question, 20 at a time, with a search and a medicine filter.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { useList } from "../../shared/useList.js";
import { useLoad } from "../../shared/useLoad.js";
import { readMedicineName } from "../cabinet/medicineNames.js";

const getAnswers = (data) => data.answers;

export default function AllQuestions({ api, base }) {
  const [searchText, setSearchText] = useState("");
  const [medicineId, setMedicineId] = useState("");
  const medicines = useLoad(api, base + "/medicine-facts");

  const query = new URLSearchParams();
  if (searchText.trim()) query.set("q", searchText.trim());
  if (medicineId) query.set("medicineId", medicineId);
  const questions = useList(
    api,
    `${base}/educational-answers?${query}`,
    getAnswers,
  );
  const isEmpty =
    !questions.isLoading && !questions.error && questions.rows.length === 0;

  return (
    <div className="stack">
      <a className="text-link" href={pageLink("medicines", "ask")}>
        <Icon name="chevron-left" size={18} />
        Ask
      </a>
      <h2 className="page-title">All questions</h2>
      <div className="toolbar">
        <label className="search-box">
          <Icon name="search" />
          <input
            type="search"
            aria-label="Search questions"
            placeholder="Search questions"
            maxLength={100}
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
          />
        </label>
        <label className="picker">
          <span>Medicine</span>
          <select
            value={medicineId}
            onChange={(event) => setMedicineId(event.target.value)}
          >
            <option value="">All medicines</option>
            {(medicines.data || []).map((medicine) => (
              <option key={medicine.id} value={medicine.id}>
                {readMedicineName(medicine.displayName).title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {questions.error && (
        <LoadError error={questions.error} onRetry={questions.reload} />
      )}
      {questions.isLoading && <LoadingRows label="Loading questions" />}
      {isEmpty && <p className="text">No questions to show.</p>}
      {questions.rows.length > 0 && (
        <ul className="row-list">
          {questions.rows.map((answer) => (
            <li key={answer.id}>
              <a href={pageLink("medicines", "ask", answer.id)}>
                <span className="row-text">
                  <strong>{answer.question}</strong>
                  <span>{formatDateTime(answer.createdAt)}</span>
                </span>
                <Icon name="chevron-right" size={18} />
              </a>
            </li>
          ))}
        </ul>
      )}
      {questions.hasMore && (
        <Button isBusy={questions.isLoadingMore} onClick={questions.loadMore}>
          Show 20 more
        </Button>
      )}
    </div>
  );
}
