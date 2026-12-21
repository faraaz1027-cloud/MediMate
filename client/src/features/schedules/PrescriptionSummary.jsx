// A2: what the prescription says. It stays beside the form to compare with.
import LoadingRows from "../../shared/LoadingRows.jsx";
import { formatAmount } from "../../shared/units.js";

export default function PrescriptionSummary({ line, isLoading }) {
  return (
    <section className="card" aria-label="From your prescription">
      <h3 className="section-title">From your prescription</h3>
      {isLoading && <LoadingRows label="Loading prescription" rows={2} />}
      {!isLoading && !line && (
        <p className="small">Choose a medicine to see what was prescribed.</p>
      )}
      {line && (
        <>
          <dl className="facts">
            <dt>Medicine</dt>
            <dd>{line.medicineText}</dd>
            <dt>Strength</dt>
            <dd>{line.strengthText || "Not written"}</dd>
            <dt>Each time</dt>
            <dd>{formatAmount(line.doseQuantity, line.doseUnit)}</dd>
            <dt>How often</dt>
            <dd>{line.frequencyText}</dd>
            <dt>For how long</dt>
            <dd>{line.durationText}</dd>
          </dl>
          <p className="text">{line.instructionsText}</p>
        </>
      )}
    </section>
  );
}
