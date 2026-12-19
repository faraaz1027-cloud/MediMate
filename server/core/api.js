// Builds the whole API: all web addresses under /api/v1.
//
// A request goes through these steps:
//   1. readSession        who is this?
//   2. authenticated      stop if nobody is signed in
//   3. csrf               for changes: does it really come from our own page?
//   4. requirePermission  may this person do this for this patient?
//   5. the route          in features/<feature>/routes.js
//   6. sendError          turns any problem into a clear answer
import { randomUUID } from "node:crypto";
import express from "express";
import { installCaregivers } from "../features/account/caregivers.js";
import { installAccount } from "../features/account/routes.js";
import { createGroq } from "../features/ask/groq.js";
import { installAsk } from "../features/ask/routes.js";
import { installCabinet } from "../features/cabinet/routes.js";
import { createRxNorm } from "../features/cabinet/rxnorm.js";
import { installDoses } from "../features/doses/routes.js";
import { installIngredientCheck } from "../features/ingredient-check/routes.js";
import { createOpenFDA } from "../features/label-info/openfda.js";
import { installLabelInfo } from "../features/label-info/routes.js";
import { installMissedDoses } from "../features/missed-doses/routes.js";
import { createOverpass } from "../features/pharmacies/overpass.js";
import { installPharmacies } from "../features/pharmacies/routes.js";
import { installPrescriptions } from "../features/prescriptions/routes.js";
import { installReports } from "../features/reports/routes.js";
import { installSchedules } from "../features/schedules/routes.js";
import { installRefillLists } from "../features/stock/refill-lists.js";
import { installStock } from "../features/stock/routes.js";
import { installTasks } from "../features/tasks/routes.js";
import { installTelegramLinks } from "../features/tasks/telegram-links.js";
import { createAccess } from "./access.js";
import { ApiError, sendError, stopWithError } from "./errors.js";
import {
  checkAllowedFields,
  parseId,
  readText,
  toPublic,
} from "./read-input.js";
import { createSaveOnce } from "./save-once.js";
import { createSessions } from "./sessions.js";
import { createTelegram } from "./telegram.js";

// Tests pass their own services and their own clock, so that they never use the
// internet and never have to wait.
export function createApi({
  db,
  rxnorm = createRxNorm(),
  openfda = createOpenFDA(),
  overpass = createOverpass(),
  telegram = createTelegram(),
  groq = createGroq(),
  secure = process.env.NODE_ENV === "production",
  origins = ["http://localhost:5173", "http://127.0.0.1:5173"],
  now = () => new Date(),
}) {
  const app = express.Router();
  const sessions = createSessions({ db, now, secure, origins });

  app.use((req, res, next) => {
    req.requestId = randomUUID();
    // Medical details must not stay in the browser's storage.
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: "64kb" }));
  app.use(sessions.readSession);

  function sendData(req, res, data, status = 200, meta = {}) {
    res
      .status(status)
      .json({ data, meta: { requestId: req.requestId, ...meta } });
  }

  // Every feature gets these helpers. Their names say what they do.
  const { checkAccess, requirePermission } = createAccess(db);
  const core = {
    db,
    now,
    csrf: sessions.csrf,
    checkAccess,
    requirePermission,
    saveOnce: createSaveOnce({ db, checkAccess, sendData }),
    stopWithError,
    parseId,
    checkAllowedFields,
    readText,
    toPublic,
    sendData,
  };

  // Addresses without a patient.
  installAccount(app, core, sessions);
  installTelegramLinks(app, core, sessions, telegram);

  // Addresses that start with /patients/{id}.
  const patient = express.Router({ mergeParams: true });
  app.use("/patients/:patientId", sessions.authenticated, patient);
  installCaregivers(patient, core);
  installPrescriptions(patient, core);
  installSchedules(patient, core);
  installStock(patient, core);
  installRefillLists(patient, core);
  installCabinet(patient, core, rxnorm);
  installLabelInfo(patient, core, openfda);
  installIngredientCheck(patient, core, rxnorm);
  installAsk(patient, core, groq);
  // Asking someone to collect a refill (A4) makes a task (C1).
  const tasks = installTasks(patient, core, telegram);
  installPharmacies(patient, core, overpass, tasks);
  installDoses(patient, core, telegram);
  installMissedDoses(patient, core, telegram);
  installReports(patient, core);

  app.use((_req, _res, next) => {
    next(new ApiError(404, "NOT_FOUND", "Endpoint not found."));
  });
  app.use(sendError);
  return app;
}
