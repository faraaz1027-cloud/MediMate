// The menu. Each section holds one or more pages, shown as tabs.
// `permission` is the first part of the permission a person needs to see a page.
export const sections = [
  {
    id: "today",
    label: "Today",
    icon: "calendar",
    pages: [
      { id: "doses", label: "Doses", permission: "dose" },
      { id: "missed-doses", label: "Missed doses", permission: "dose" },
    ],
  },
  {
    id: "medicines",
    label: "Medicines",
    icon: "pill",
    pages: [
      { id: "cabinet", label: "My cabinet", permission: "cabinet" },
      { id: "label-info", label: "Label information", permission: "cabinet" },
      {
        id: "ingredient-check",
        label: "Ingredient check",
        permission: "cabinet",
      },
      { id: "ask", label: "Ask", permission: "cabinet" },
    ],
  },
  {
    id: "prescriptions",
    label: "Prescriptions",
    icon: "file",
    isExtra: true,
    pages: [
      {
        id: "prescriptions",
        label: "Prescriptions",
        permission: "prescription",
      },
      { id: "schedules", label: "Schedules", permission: "schedule" },
    ],
  },
  {
    id: "refills",
    label: "Refills",
    icon: "package",
    pages: [
      { id: "stock", label: "Stock", permission: "stock" },
      { id: "lists", label: "Refill lists", permission: "stock" },
      { id: "pharmacies", label: "Pharmacies", permission: "stock" },
    ],
  },
  {
    id: "care-team",
    label: "Care team",
    icon: "users",
    pages: [
      { id: "tasks", label: "Tasks", permission: "task" },
      { id: "telegram", label: "Telegram", permission: "task" },
    ],
  },
  {
    id: "reports",
    label: "Reports",
    icon: "chart",
    isExtra: true,
    pages: [{ id: "reports", label: "Reports", permission: "report" }],
  },
];

// Any one of these rights is enough to open a page.
const openingRights = ["read", "write"];

// Returns only the sections and pages this person is allowed to open.
export function getVisibleSections(permissions = []) {
  function canOpen(page) {
    return permissions.some((name) => {
      const [area, right] = name.split(".");
      return area === page.permission && openingRights.includes(right);
    });
  }
  return sections
    .map((section) => ({ ...section, pages: section.pages.filter(canOpen) }))
    .filter((section) => section.pages.length > 0);
}

// Builds a page address, for example "#/medicines/label-info/123".
export function pageLink(sectionId, pageId, detail = "", option = "") {
  const parts = [sectionId, pageId, detail, option].filter(Boolean);
  return "#/" + parts.join("/");
}
