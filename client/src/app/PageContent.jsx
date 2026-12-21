import AskPage from "../features/ask/AskPage.jsx";
import CabinetPage from "../features/cabinet/CabinetPage.jsx";
import DosesPage from "../features/doses/DosesPage.jsx";
import IngredientCheckPage from "../features/ingredient-check/IngredientCheckPage.jsx";
import LabelPage from "../features/label-info/LabelPage.jsx";
import MissedDosesPage from "../features/missed-doses/MissedDosesPage.jsx";
import PharmaciesPage from "../features/pharmacies/PharmaciesPage.jsx";
import PrescriptionsPage from "../features/prescriptions/PrescriptionsPage.jsx";
import ReportsPage from "../features/reports/ReportsPage.jsx";
import SchedulesPage from "../features/schedules/SchedulesPage.jsx";
import RefillListsPage from "../features/stock/RefillListsPage.jsx";
import StockPage from "../features/stock/StockPage.jsx";
import TasksPage from "../features/tasks/TasksPage.jsx";
import TelegramPage from "../features/tasks/TelegramPage.jsx";

// Every page in the menu. The names are the page IDs in navigation.js.
const pages = {
  doses: DosesPage,
  "missed-doses": MissedDosesPage,
  cabinet: CabinetPage,
  "label-info": LabelPage,
  "ingredient-check": IngredientCheckPage,
  ask: AskPage,
  prescriptions: PrescriptionsPage,
  schedules: SchedulesPage,
  stock: StockPage,
  lists: RefillListsPage,
  pharmacies: PharmaciesPage,
  tasks: TasksPage,
  telegram: TelegramPage,
  reports: ReportsPage,
};

// Shows the page that the menu points to.
export default function PageContent({
  pageId,
  detail,
  option,
  api,
  user,
  patient,
}) {
  const Page = pages[pageId];
  return (
    <Page
      key={patient.id}
      api={api}
      patientId={patient.id}
      userId={user.id}
      canEdit={patient.permissions.includes("cabinet.write")}
      isOwner={patient.role === "owner"}
      permissions={patient.permissions}
      detail={detail}
      option={option}
    />
  );
}
