// A3: one list of medicines to buy. Tick each medicine when it is collected.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import CheckField from "../../shared/CheckField.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { formatAmount } from "../../shared/units.js";
import { useSave } from "../../shared/useSave.js";
import { readMedicineName } from "../cabinet/medicineNames.js";
import AssignCollection from "../pharmacies/AssignCollection.jsx";
import BuyAmountForm from "./BuyAmountForm.jsx";

export default function RefillList({
  api,
  base,
  savedList,
  canEdit,
  canAssign,
  onFinished,
}) {
  const { save, isSaving, error } = useSave(api);
  // The server sends the new list after each change. Keep that one.
  const [list, setList] = useState(savedList);
  const [isAssigning, setIsAssigning] = useState(false);
  // The medicine whose amount is being changed.
  const [openItemId, setOpenItemId] = useState(null);

  const path = `${base}/refill-lists/${list.id}`;
  const isOpen = list.status === "open";
  const canChange = canEdit && isOpen;
  const isCollected = list.items.every((item) => item.state === "collected");

  async function changeItem(item, changes) {
    const saved = await save("PATCH", `${path}/items/${item.id}`, {
      expectedRevision: list.revision,
      state: item.state,
      ...changes,
    });
    if (!saved) return;
    setList(saved);
    setOpenItemId(null);
  }

  async function finish() {
    const expectedRevision = list.revision;
    const saved = await save("POST", path + "/complete", { expectedRevision });
    if (saved) onFinished();
  }

  const createdAt = formatDateTime(list.createdAt);
  return (
    <section className="card" aria-label={`List of ${createdAt}`}>
      <div className="title-and-badge">
        <h3 className="section-title">{createdAt}</h3>
        {list.collectionTaskId && <Badge>Someone is collecting it</Badge>}
      </div>
      <ul className="line-list">
        {list.items.map((item) => (
          <li key={item.id}>
            <div className="history-row">
              <CheckField
                checked={item.state === "collected"}
                disabled={!canChange || isSaving}
                onChange={(isTicked) =>
                  changeItem(item, { state: isTicked ? "collected" : "needed" })
                }
              >
                {readMedicineName(item.medicineText).title}
                {item.requestedQuantity &&
                  `, ${formatAmount(item.requestedQuantity, item.unit)}`}
              </CheckField>
              {canChange && openItemId !== item.id && (
                <Button kind="quiet" onClick={() => setOpenItemId(item.id)}>
                  {item.requestedQuantity ? "Change amount" : "Add amount"}
                </Button>
              )}
            </div>
            {openItemId === item.id && (
              <BuyAmountForm
                item={item}
                isSaving={isSaving}
                onSave={(requestedQuantity) =>
                  changeItem(item, { requestedQuantity })
                }
                onCancel={() => setOpenItemId(null)}
              />
            )}
          </li>
        ))}
      </ul>
      {error && <Notice>{error.message}</Notice>}
      {canChange && !isAssigning && (
        <div className="button-row">
          <Button
            kind="save"
            icon="check"
            isBusy={isSaving}
            disabled={!isCollected}
            onClick={finish}
          >
            Finish list
          </Button>
          {canAssign && !list.collectionTaskId && (
            <Button onClick={() => setIsAssigning(true)}>
              Ask someone to collect
            </Button>
          )}
          {list.collectionTaskId && (
            <a
              className="text-link"
              href={pageLink("care-team", "tasks", list.collectionTaskId)}
            >
              See the task
            </a>
          )}
        </div>
      )}
      {isAssigning && (
        <AssignCollection
          api={api}
          base={base}
          list={list}
          onCancel={() => setIsAssigning(false)}
          onAssigned={({ task, refillListRevision }) => {
            setIsAssigning(false);
            setList({
              ...list,
              revision: refillListRevision,
              collectionTaskId: task.id,
            });
          }}
        />
      )}
    </section>
  );
}
