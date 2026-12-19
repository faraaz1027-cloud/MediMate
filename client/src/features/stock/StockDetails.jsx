// A3: the count of one medicine: what is left, how long it lasts, and changes.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import MoreMenu from "../../shared/MoreMenu.jsx";
import Notice from "../../shared/Notice.jsx";
import PageColumns from "../../shared/PageColumns.jsx";
import { useMessage } from "../../shared/message.js";
import { formatAmount } from "../../shared/units.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import { readMedicineName } from "../cabinet/medicineNames.js";
import CorrectCountForm from "./CorrectCountForm.jsx";
import FirstCountForm from "./FirstCountForm.jsx";
import LowStockForm from "./LowStockForm.jsx";
import RefillForm from "./RefillForm.jsx";
import StockDuration from "./StockDuration.jsx";
import StockHistory from "./StockHistory.jsx";
import StockStatus from "./StockStatus.jsx";
import UncountedDoses from "./UncountedDoses.jsx";

export default function StockDetails({ api, patientId, canEdit, medicineId }) {
  const path = `/patients/${patientId}/cabinet-items/${medicineId}`;
  const {
    data: stock,
    error,
    isLoading,
    reload,
  } = useLoad(api, path + "/stock");
  const { save, isSaving, error: listError } = useSave(api);
  const showMessage = useMessage();
  // Which form is open: "refill", "correct", "warning" or nothing.
  const [openForm, setOpenForm] = useState("");

  if (isLoading) return <LoadingRows label="Loading stock" />;
  if (error) return <LoadError error={error} onRetry={reload} />;

  const { title, details } = readMedicineName(stock.medicineText);
  const isCounted = stock.balance !== null;
  const canChange = canEdit && stock.itemStatus === "active";

  function finishForm(message) {
    setOpenForm("");
    showMessage(message);
    reload();
  }

  async function addToList() {
    const items = [{ cabinetItemId: medicineId, unit: stock.unit }];
    const listsPath = `/patients/${patientId}/refill-lists`;
    const saved = await save("POST", listsPath, { items });
    if (!saved) return;
    showMessage("Added to a new refill list.", {
      label: "See refill lists",
      href: pageLink("refills", "lists"),
    });
  }

  const form = {
    api,
    path,
    stock,
    onSaved: finishForm,
    onCancel: () => setOpenForm(""),
  };

  return (
    <div className="stack">
      <a className="text-link" href={pageLink("refills", "stock")}>
        <Icon name="chevron-left" size={18} />
        Stock
      </a>
      <div className="page-head">
        <div className="title-and-badge">
          <h2 className="page-title">{title}</h2>
          <StockStatus stock={stock} />
        </div>
        {canChange && isCounted && (
          <MoreMenu
            label="More actions"
            actions={[
              { label: "Add to a refill list", onSelect: addToList },
              {
                label: "Low stock warning",
                onSelect: () => setOpenForm("warning"),
              },
            ]}
          />
        )}
      </div>
      {details && <p className="small">{details}</p>}
      {listError && <Notice>{listError.message}</Notice>}

      <PageColumns
        side={
          <>
            {stock.pendingDeductions.length > 0 && (
              <UncountedDoses
                api={api}
                path={path}
                stock={stock}
                canChange={canChange && isCounted}
                onSaved={finishForm}
              />
            )}
            <StockHistory
              key={stock.revision}
              api={api}
              path={path}
              isOpenAtStart
            />
          </>
        }
      >
        {isCounted && (
          <section className="card" aria-label="Amount left">
            <div>
              <p className="big-number">
                {formatAmount(stock.balance, stock.unit)} left
              </p>
              <StockDuration stock={stock} />
            </div>
            {canChange && !openForm && (
              <div className="button-row">
                <Button
                  kind="go"
                  disabled={isSaving}
                  onClick={() => setOpenForm("refill")}
                >
                  Record a refill
                </Button>
                <Button
                  disabled={isSaving}
                  onClick={() => setOpenForm("correct")}
                >
                  Correct the count
                </Button>
              </div>
            )}
          </section>
        )}
        {canChange && !isCounted && (
          <FirstCountForm
            api={api}
            path={path}
            stock={stock}
            onSaved={finishForm}
            onReload={reload}
          />
        )}
        {!canChange && !isCounted && (
          <p className="text">This medicine has not been counted.</p>
        )}
        {openForm === "refill" && <RefillForm {...form} />}
        {openForm === "correct" && <CorrectCountForm {...form} />}
        {openForm === "warning" && <LowStockForm {...form} />}
      </PageColumns>
    </div>
  );
}
