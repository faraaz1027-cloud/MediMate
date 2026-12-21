// B1 My cabinet. Owner: Faraaz.
// Shows one of three screens, depending on the web address:
//   #/medicines/cabinet        the list
//   #/medicines/cabinet/add    add a medicine
//   #/medicines/cabinet/{id}   one medicine
import AddMedicine from "./AddMedicine.jsx";
import CabinetList from "./CabinetList.jsx";
import MedicineDetails from "./MedicineDetails.jsx";

export default function CabinetPage({ api, patientId, canEdit, detail }) {
  const shared = { api, patientId, canEdit };
  if (detail === "add" && canEdit) return <AddMedicine {...shared} />;
  if (detail && detail !== "add") {
    return <MedicineDetails key={detail} {...shared} medicineId={detail} />;
  }
  return <CabinetList {...shared} />;
}
