// A3: doses that were taken, but could not be subtracted by themselves. The
// person decides, because the count may already include them.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { useSave } from "../../shared/useSave.js";

const reasons = {
  OPENING_REQUIRED: "Taken before the first count",
  INSUFFICIENT_STOCK: "The count is too low for this dose",
  UNIT_OR_QUANTITY_UNAVAILABLE: "The dose and the stock use different units",
  ITEM_INACTIVE: "The medicine was archived",
};

export default function UncountedDoses({
  api,
  path,
  stock,
  canChange,
  onSaved,
}) {
  const { save, isSaving, error } = useSave(api);
  const [problem, setProblem] = useState("");
  const doses = stock.pendingDeductions;

  async function subtract(dose) {
    setProblem("");
    const result = await save(
      "POST",
      `${path}/stock-reconciliation/${dose.id}`,
      { expectedActionRevision: dose.actionRevision },
    );
    if (!result) return;
    if (result.stockSyncStatus === "applied") onSaved("Dose subtracted.");
    else setProblem(`Not subtracted. ${reasons[result.stockIssue]}.`);
  }

  // Sends the doses on the screen, so only the ones that the person saw change.
  async function keepCount() {
    setProblem("");
    const seenDoses = doses.map(({ id, actionRevision }) => ({
      id,
      actionRevision,
    }));
    const result = await save("POST", `${path}/stock-reconciliation`, {
      doses: seenDoses,
    });
    if (result) onSaved("Done. Your count stays the same.");
  }

  return (
    <section className="card" aria-label="Doses to check">
      <div>
        <h3 className="section-title">Doses not subtracted yet</h3>
        {canChange && (
          <p className="small">
            Did you count after taking them? Then your count already includes
            them. If not, subtract them.
          </p>
        )}
      </div>
      {canChange && (
        <div className="button-row">
          <Button isBusy={isSaving} onClick={keepCount}>
            My count already includes {doses.length === 1 ? "this" : "these"}
          </Button>
        </div>
      )}
      <ul className="line-list">
        {doses.map((dose) => (
          <li key={dose.id} className="history-row">
            <span className="row-text">
              <strong>{formatDateTime(dose.dueAtUTC)}</strong>
              <span>{reasons[dose.stockIssue]}</span>
            </span>
            {canChange && (
              <Button isBusy={isSaving} onClick={() => subtract(dose)}>
                Subtract
              </Button>
            )}
          </li>
        ))}
      </ul>
      {stock.nextPendingCursor && (
        <p className="small">More doses appear here after you finish these.</p>
      )}
      {(error || problem) && <Notice>{error?.message || problem}</Notice>}
    </section>
  );
}
