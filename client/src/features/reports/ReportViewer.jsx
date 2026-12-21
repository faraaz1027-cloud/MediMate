// C4: the PDF itself, on the page. Some phones cannot show a PDF inside a page,
// so the link below it always works.
import Button from "../../shared/Button.jsx";
import { useShowOnScreen } from "../../shared/useShowOnScreen.js";

export default function ReportViewer({ report, onClose }) {
  const box = useShowOnScreen();
  return (
    <section className="card report-viewer" aria-label="Visit report" ref={box}>
      <div className="page-head">
        <h2 className="section-title">Visit report</h2>
        <div className="button-row">
          <a
            className="button button-secondary"
            href={report.url}
            download={report.fileName}
          >
            Download again
          </a>
          <Button kind="quiet" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
      {/* The part after "#" hides the column with small pages. */}
      <iframe src={report.url + "#navpanes=0"} title="Visit report as PDF" />
    </section>
  );
}
