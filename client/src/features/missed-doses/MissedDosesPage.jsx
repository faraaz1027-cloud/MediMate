// C3 Missed doses: doses that nobody recorded, and who checks on them.
// Owner: Sahir. Shows the list, and beside it the missed dose in the address:
//   #/today/missed-doses        only the list
//   #/today/missed-doses/{id}   the list and one missed dose
import PageColumns from "../../shared/PageColumns.jsx";
import FollowUpSettings from "./FollowUpSettings.jsx";
import MissedDoseDetails from "./MissedDoseDetails.jsx";
import MissedDoseList from "./MissedDoseList.jsx";
import { useList } from "../../shared/useList.js";
import { useRefresh } from "../../shared/useRefresh.js";

const ROWS_PER_PAGE = 20;

// The rows sit inside a larger answer.
const getRows = (data) => data.followups;

export default function MissedDosesPage({
  api,
  patientId,
  permissions,
  isOwner,
  detail,
}) {
  const base = `/patients/${patientId}`;
  const canRead = permissions.includes("dose.read");
  const canRecord = permissions.includes("dose.record");
  const listPath = (status) =>
    canRead ? `${base}/followups?status=${status}` : null;

  const open = useList(api, listPath("open"), getRows);
  const resolved = useList(api, listPath("resolved"), getRows);
  useRefresh(open.reload, open.rows.length > ROWS_PER_PAGE);

  function reloadLists() {
    open.reload();
    resolved.reload();
  }

  if (!canRead) {
    return (
      <p className="text">You cannot view the missed doses of this patient.</p>
    );
  }
  const settings = isOwner && (
    <FollowUpSettings api={api} base={base} canChange={canRecord} />
  );
  if (!detail) {
    return (
      <PageColumns side={settings}>
        <MissedDoseList open={open} resolved={resolved} openId={detail} />
      </PageColumns>
    );
  }
  // With one missed dose open, its details take the right side.
  return (
    <div className="stack">
      {settings}
      <div className="pick-and-check">
        <MissedDoseList open={open} resolved={resolved} openId={detail} />
        {detail && (
          <MissedDoseDetails
            key={detail}
            api={api}
            path={`${base}/followups/${detail}`}
            canRecord={canRecord}
            onChanged={reloadLists}
          />
        )}
      </div>
    </div>
  );
}
