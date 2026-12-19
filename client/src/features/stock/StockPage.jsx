// A3 Stock. Owner: Sadat.
// Shows one of two screens, depending on the web address:
//   #/refills/stock        all medicines with their count
//   #/refills/stock/{id}   the count of one medicine
import StockDetails from "./StockDetails.jsx";
import StockList from "./StockList.jsx";

export default function StockPage({ api, patientId, permissions, detail }) {
  const canEdit = permissions.includes("stock.write");
  if (!permissions.includes("stock.read")) {
    return <p className="text">You cannot view the stock of this patient.</p>;
  }
  if (detail) {
    return (
      <StockDetails
        key={detail}
        api={api}
        patientId={patientId}
        canEdit={canEdit}
        medicineId={detail}
      />
    );
  }
  return <StockList api={api} patientId={patientId} />;
}
