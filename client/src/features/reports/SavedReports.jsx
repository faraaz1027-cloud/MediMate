// C4: make a PDF, and open the ones that were made in the last 24 hours.
import { useEffect, useState } from "react";
import Button from "../../shared/Button.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import Notice from "../../shared/Notice.jsx";
import { TIME_ZONE, formatDate, formatDateTime } from "../../shared/dates.js";
import { useList } from "../../shared/useList.js";
import { useSave } from "../../shared/useSave.js";
import ReportViewer from "./ReportViewer.jsx";

// The rows sit inside a larger answer. Expired reports cannot be opened.
const getRows = (data) => data.exports.filter((report) => !report.expired);

export default function SavedReports({ api, base, range }) {
  const path = base + "/report-exports";
  const reports = useList(api, path, getRows);
  const { save, isSaving, error: saveError } = useSave(api);
  // The open report: { url, fileName }. The url points to the PDF in memory.
  const [openReport, setOpenReport] = useState(null);
  const [isOpening, setIsOpening] = useState(false);
  const [openError, setOpenError] = useState(null);

  // Give the memory back when another report opens or the page closes.
  useEffect(() => {
    if (!openReport) return undefined;
    return () => URL.revokeObjectURL(openReport.url);
  }, [openReport]);

  async function createReport() {
    const saved = await save("POST", path, {
      ...range,
      displayTimezone: TIME_ZONE,
    });
    if (!saved) return;
    reports.reload();
    await showReport(saved.id);
  }

  // Downloads the PDF, and shows the same file on the page.
  async function showReport(id) {
    setIsOpening(true);
    setOpenError(null);
    try {
      const { data: pdf } = await api(`${path}/${id}/content`, {
        responseType: "blob",
      });
      const report = {
        url: URL.createObjectURL(pdf),
        fileName: `MediMate-visit-report-${id.slice(-6)}.pdf`,
      };
      setOpenReport(report);
      download(report);
    } catch (problem) {
      setOpenError(problem);
    } finally {
      setIsOpening(false);
    }
  }

  const error = saveError || openError;
  return (
    <>
      <section className="card" aria-label="PDF reports">
        <div>
          <h2 className="section-title">PDF for your doctor</h2>
          <p className="small">
            It has the doses, refills and notes of these dates.
          </p>
        </div>
        <div>
          <Button
            kind="go"
            icon="file"
            isBusy={isSaving || isOpening}
            disabled={!range}
            onClick={createReport}
          >
            Create PDF
          </Button>
        </div>
        {error && <Notice>{error.message}</Notice>}
        {reports.error && (
          <LoadError error={reports.error} onRetry={reports.reload} />
        )}
        {reports.rows.length > 0 && (
          <>
            <ul className="history-list">
              {reports.rows.map((report) => (
                <li key={report.id}>
                  <button
                    type="button"
                    disabled={isOpening}
                    onClick={() => showReport(report.id)}
                  >
                    <Icon name="file" />
                    <span className="row-text">
                      <strong>
                        {formatDate(report.fromUTC)} to{" "}
                        {formatDate(report.toUTC)}
                      </strong>
                      <span>Made {formatDateTime(report.generatedAt)}</span>
                    </span>
                    <Icon name="chevron-right" size={18} />
                  </button>
                </li>
              ))}
            </ul>
            <p className="small">A report is kept for 24 hours.</p>
          </>
        )}
        {reports.hasMore && reports.rows.length > 0 && (
          <Button isBusy={reports.isLoadingMore} onClick={reports.loadMore}>
            Show more
          </Button>
        )}
      </section>
      {openReport && (
        <ReportViewer
          key={openReport.url}
          report={openReport}
          onClose={() => setOpenReport(null)}
        />
      )}
    </>
  );
}

function download({ url, fileName }) {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
}
