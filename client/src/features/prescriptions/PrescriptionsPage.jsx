// A1 Prescriptions. Owner: Sadat.
// Shows one of these screens, depending on the web address:
//   #/prescriptions/prescriptions               the list
//   #/prescriptions/prescriptions/add           steps 1 and 2 of a new one
//   #/prescriptions/prescriptions/{id}          one prescription
//   #/prescriptions/prescriptions/{id}/confirm  step 3 of a draft
import AddPrescription from "./AddPrescription.jsx";
import PrescriptionDetails from "./PrescriptionDetails.jsx";
import PrescriptionList from "./PrescriptionList.jsx";

export default function PrescriptionsPage({
  api,
  patientId,
  permissions,
  detail,
  option,
}) {
  const can = {
    read: permissions.includes("prescription.read"),
    edit: permissions.includes("prescription.write"),
    confirm: permissions.includes("prescription.confirm"),
    seeCabinet: permissions.includes("cabinet.read"),
    addToCabinet: permissions.includes("cabinet.write"),
    makeSchedule:
      permissions.includes("schedule.write") &&
      permissions.includes("prescription.read") &&
      permissions.includes("cabinet.read"),
  };
  const shared = { api, patientId, can };

  if (detail === "add" && can.edit) return <AddPrescription {...shared} />;
  if (detail && detail !== "add" && can.read) {
    return (
      <PrescriptionDetails
        key={detail}
        {...shared}
        prescriptionId={detail}
        isConfirming={option === "confirm"}
      />
    );
  }
  return <PrescriptionList {...shared} />;
}
