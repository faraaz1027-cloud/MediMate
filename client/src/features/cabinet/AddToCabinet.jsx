// B1, used by A1 and A2: puts a medicine from a prescription in the cabinet with
// one press, so the person does not have to leave the form they are filling in.
import Button from "../../shared/Button.jsx";
import Notice from "../../shared/Notice.jsx";
import { useSave } from "../../shared/useSave.js";

// The cabinet only knows a form for these units.
const formOfUnit = { tablet: "tablet", capsule: "capsule" };

// `medicine` is a line of a prescription: { medicineText, strengthText, doseUnit }.
// `cabinetItems` are the medicines in the cabinet now. `onAdded` gets the
// medicine to link, a new one or one that was there already.
export default function AddToCabinet({
  api,
  patientId,
  medicine,
  cabinetItems,
  onAdded,
}) {
  const { save, isSaving, error } = useSave(api);
  const name = medicine.medicineText.trim();
  if (!name) return null;

  // The same name twice would mean two counts of stock for one medicine.
  const sameName = cabinetItems.find(
    (item) => item.displayName.trim().toLowerCase() === name.toLowerCase(),
  );
  if (sameName) {
    return (
      <Button icon="check" onClick={() => onAdded(sameName)}>
        Use “{name}” from my cabinet
      </Button>
    );
  }

  async function add() {
    const strength = medicine.strengthText?.trim();
    const form = formOfUnit[medicine.doseUnit];
    const added = await save("POST", `/patients/${patientId}/cabinet-items`, {
      entryType: "manual",
      displayName: name,
      ...(strength && { strengthText: strength }),
      ...(form && { form }),
    });
    if (added) onAdded(added);
  }

  return (
    <div className="add-to-cabinet">
      <Button icon="plus" isBusy={isSaving} onClick={add}>
        Add “{name}” to my cabinet
      </Button>
      <p className="small">
        It is added as written here, without a label or ingredient list. For
        those, search for it later in My cabinet.
      </p>
      {error && <Notice>{error.message}</Notice>}
    </div>
  );
}
