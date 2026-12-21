// A3: every medicine in the cabinet, with how much is left.
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { formatAmount } from "../../shared/units.js";
import { useList } from "../../shared/useList.js";
import { readMedicineName } from "../cabinet/medicineNames.js";
import StockStatus from "./StockStatus.jsx";

export default function StockList({ api, patientId }) {
  const stocks = useList(api, `/patients/${patientId}/inventory-items`);

  if (stocks.isLoading) return <LoadingRows label="Loading stock" />;
  return (
    <div className="stack">
      {stocks.error && (
        <LoadError error={stocks.error} onRetry={stocks.reload} />
      )}
      {!stocks.error && stocks.rows.length === 0 && <EmptyStock />}
      {stocks.rows.length > 0 && (
        <ul className="row-list">
          {stocks.rows.map((stock) => {
            const { title, details } = readMedicineName(stock.medicineText);
            const isCounted = stock.balance !== null;
            return (
              <li key={stock.cabinetItemId}>
                <a href={pageLink("refills", "stock", stock.cabinetItemId)}>
                  <span className="row-text">
                    <strong>{title}</strong>
                    <span>{details}</span>
                  </span>
                  {isCounted && (
                    <span>{formatAmount(stock.balance, stock.unit)} left</span>
                  )}
                  <StockStatus stock={stock} />
                  <Icon name="chevron-right" size={18} />
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {stocks.hasMore && (
        <Button isBusy={stocks.isLoadingMore} onClick={stocks.loadMore}>
          Show more
        </Button>
      )}
    </div>
  );
}

function EmptyStock() {
  return (
    <div className="empty">
      <p>Add a medicine to your cabinet first. You can count it here.</p>
      <a
        className="button button-go"
        href={pageLink("medicines", "cabinet", "add")}
      >
        Add medicine
      </a>
    </div>
  );
}
