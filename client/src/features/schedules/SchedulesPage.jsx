// A2 Schedules. Owner: Sadat.
// Shows one of these screens, depending on the web address:
//   #/prescriptions/schedules           the list
//   #/prescriptions/schedules/new       make a schedule
//   #/prescriptions/schedules/new/{id}  the same, for one prescription
//   #/prescriptions/schedules/{id}      one schedule
import ScheduleDetails from "./ScheduleDetails.jsx";
import ScheduleForm from "./ScheduleForm.jsx";
import ScheduleList from "./ScheduleList.jsx";

export default function SchedulesPage({
  api,
  patientId,
  permissions,
  detail,
  option,
}) {
  const canWrite = permissions.includes("schedule.write");
  const can = {
    read: permissions.includes("schedule.read"),
    pause: canWrite,
    addToCabinet: permissions.includes("cabinet.write"),
    // A schedule is made from a prescription and a medicine in the cabinet.
    plan:
      canWrite &&
      permissions.includes("prescription.read") &&
      permissions.includes("cabinet.read"),
  };
  const shared = { api, patientId, can };

  if (detail === "new" && can.plan) {
    return <ScheduleForm {...shared} prescriptionId={option} />;
  }
  if (detail && detail !== "new" && can.read) {
    return <ScheduleDetails key={detail} {...shared} scheduleId={detail} />;
  }
  return <ScheduleList {...shared} />;
}
