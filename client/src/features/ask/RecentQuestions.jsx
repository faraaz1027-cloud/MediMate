// B4: the last three questions. The full list has its own page.
import { pageLink } from "../../app/navigation.js";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import { useLoad } from "../../shared/useLoad.js";

const QUESTIONS_SHOWN = 3;

export default function RecentQuestions({ api, base, openAnswerId }) {
  // Opening a new answer loads this list again.
  const path = base + "/educational-answers";
  const { data, error, reload } = useLoad(api, path, openAnswerId);

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data || data.answers.length === 0) return null;

  return (
    <section className="card" aria-label="Recent questions">
      <div className="page-head">
        <h2 className="section-title">Recent questions</h2>
        <a className="text-link" href={pageLink("medicines", "ask", "all")}>
          See all
        </a>
      </div>
      <ul className="history-list">
        {data.answers.slice(0, QUESTIONS_SHOWN).map((answer) => (
          <li key={answer.id}>
            <a
              href={pageLink("medicines", "ask", answer.id)}
              aria-current={answer.id === openAnswerId ? "true" : undefined}
            >
              <span className="row-text">{answer.question}</span>
              <Icon name="chevron-right" size={18} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
