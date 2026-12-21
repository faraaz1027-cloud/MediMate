// What a caregiver may do, in words instead of the server's short names.
//
// The server knows rights such as "dose.read" and "dose.record". People choose
// one level for each area, and this file turns that level into rights.

const noAccess = { label: "No access", rights: [] };

export const areas = [
  {
    id: "dose",
    label: "Doses and missed doses",
    levels: [
      noAccess,
      { label: "View", rights: ["dose.read"] },
      { label: "View and record", rights: ["dose.read", "dose.record"] },
    ],
  },
  {
    id: "task",
    label: "Tasks",
    levels: [
      noAccess,
      { label: "View", rights: ["task.read"] },
      { label: "View and change", rights: ["task.read", "task.write"] },
    ],
  },
  {
    id: "cabinet",
    label: "Medicines",
    levels: [
      noAccess,
      { label: "View", rights: ["cabinet.read"] },
      { label: "View and change", rights: ["cabinet.read", "cabinet.write"] },
    ],
  },
  {
    id: "prescription",
    label: "Prescriptions",
    levels: [
      noAccess,
      { label: "View", rights: ["prescription.read"] },
      {
        label: "View and write drafts",
        rights: ["prescription.read", "prescription.write"],
      },
      {
        label: "View, write and confirm",
        rights: [
          "prescription.read",
          "prescription.write",
          "prescription.confirm",
        ],
      },
    ],
  },
  {
    id: "schedule",
    label: "Schedules",
    levels: [
      noAccess,
      { label: "View", rights: ["schedule.read"] },
      { label: "View and change", rights: ["schedule.read", "schedule.write"] },
    ],
  },
  {
    id: "stock",
    label: "Stock and refills",
    levels: [
      noAccess,
      { label: "View", rights: ["stock.read"] },
      { label: "View and change", rights: ["stock.read", "stock.write"] },
    ],
  },
  {
    id: "report",
    label: "Reports",
    levels: [
      noAccess,
      { label: "View", rights: ["report.read"] },
      { label: "View and add notes", rights: ["report.read", "report.write"] },
    ],
  },
];

// A new caregiver can check missed doses and view the rest.
export const firstRights = [
  "dose.read",
  "dose.record",
  "task.read",
  "task.write",
  "cabinet.read",
  "prescription.read",
  "schedule.read",
  "stock.read",
  "report.read",
];

// Returns the number of the highest level that these rights include.
export function findLevel(area, rights) {
  return area.levels.findLastIndex((level) =>
    level.rights.every((right) => rights.includes(right)),
  );
}

// "Doses and missed doses: View and record", for every area that is open.
export function describeRights(rights) {
  return areas
    .map((area) => ({ area, level: findLevel(area, rights) }))
    .filter(({ level }) => level > 0)
    .map(({ area, level }) => `${area.label}: ${area.levels[level].label}`);
}
