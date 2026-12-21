// Above today's doses: what to do next, and which medicines run low.
// It helps new people through the main path: medicine, prescription, schedule,
// doses, refill. It shows nothing when there is nothing to do.
import { pageLink } from "../../app/navigation.js";
import Icon from "../../shared/Icon.jsx";
import { formatAmount } from "../../shared/units.js";
import { useLoad } from "../../shared/useLoad.js";
import { readMedicineName } from "../cabinet/medicineNames.js";

export default function NextSteps({ api, patientId, permissions }) {
  const base = `/patients/${patientId}`;
  // Only ask for what this person may see. The rest stays empty.
  const pathIf = (right, path) =>
    permissions.includes(right) ? base + path : null;
  const medicines = useLoad(
    api,
    pathIf("cabinet.read", "/cabinet-items?limit=1"),
  );
  const prescriptions = useLoad(
    api,
    pathIf("prescription.read", "/prescriptions?status=active&limit=100"),
  );
  const schedules = useLoad(api, pathIf("schedule.read", "/schedules?limit=1"));
  const stocks = useLoad(
    api,
    pathIf("stock.read", "/inventory-items?limit=100"),
  );

  const steps = [
    ...findSetupSteps({
      medicines: medicines.data,
      prescriptions: prescriptions.data,
      schedules: schedules.data,
      permissions,
    }),
    ...findLowStock(stocks.data),
  ];
  if (steps.length === 0) return null;

  return (
    <section className="stack" aria-label="Next steps">
      <h2 className="section-title">Next steps</h2>
      <ul className="row-list">
        {steps.map((step) => (
          <li key={step.href}>
            <a href={step.href}>
              <Icon name={step.icon} />
              <span className="row-text">
                <strong>{step.title}</strong>
                <span>{step.text}</span>
              </span>
              <Icon name="chevron-right" size={18} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

// A list is null while it loads, or when this person may not see it. Then
// nothing is known about it, so no step is suggested.
function findSetupSteps({ medicines, prescriptions, schedules, permissions }) {
  const steps = [];
  const may = (right) => permissions.includes(right);

  if (medicines?.length === 0 && may("cabinet.write")) {
    steps.push({
      icon: "pill",
      title: "Add your first medicine",
      text: "Search for it, or type it from the package.",
      href: pageLink("medicines", "cabinet", "add"),
    });
  }
  if (prescriptions?.length === 0 && may("prescription.write")) {
    steps.push({
      icon: "file",
      title: "Add a prescription",
      text: "Take a photo, or type it yourself.",
      href: pageLink("prescriptions", "prescriptions", "add"),
    });
  }
  const drafts = (prescriptions || []).filter((one) => one.draftVersionId);
  if (may("prescription.confirm")) {
    for (const draft of drafts) {
      steps.push({
        icon: "file",
        title: `Confirm ${draft.title || "your prescription"}`,
        text: "Check the details before you use it.",
        href: pageLink("prescriptions", "prescriptions", draft.id),
      });
    }
  }
  const isConfirmed = prescriptions?.some((one) => one.currentVersionId);
  if (isConfirmed && schedules?.length === 0 && may("schedule.write")) {
    steps.push({
      icon: "clock",
      title: "Make a schedule",
      text: "Then your doses appear here every day.",
      href: pageLink("prescriptions", "schedules", "new"),
    });
  }
  return steps;
}

function findLowStock(stocks) {
  return (stocks || [])
    .filter((stock) => stock.lowStock && stock.itemStatus === "active")
    .map((stock) => ({
      icon: "package",
      title: `${readMedicineName(stock.medicineText).title} is running low`,
      text: `${formatAmount(stock.balance, stock.unit)} left`,
      href: pageLink("refills", "stock", stock.cabinetItemId),
    }));
}
