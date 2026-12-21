// Saves a change exactly once, also when the same request arrives twice.
//
// The browser sends a one-time key with every change. A double press, or a second
// try after a lost connection, has the same key. The first answer is then sent
// again, and nothing is saved twice.
import { createHash } from "node:crypto";
import { stopWithError } from "./errors.js";

const KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONGO_DUPLICATE = 11000;

export function createSaveOnce({ db, checkAccess, sendData }) {
  // `permission`  the right that is needed. It is checked again at this moment.
  // `work`        gets the database session, saves everything, and returns the
  //               answer. If it fails, nothing is saved.
  // `status`      201 for something new, and 200 for a change.
  // `prepare`     slow work before the transaction, such as asking RxNorm.
  // `present`     can add something to the answer that must not be stored.
  return async function saveOnce(
    req,
    res,
    permission,
    work,
    status = 201,
    prepare = null,
    present = (answer) => answer,
  ) {
    const key = req.get("Idempotency-Key");
    if (!KEY_PATTERN.test(key || "")) {
      stopWithError(
        400,
        "IDEMPOTENCY_REQUIRED",
        "Supply a UUID Idempotency-Key.",
      );
    }
    const route =
      req.method + (req.patient ? "/patients/:patientId" : "") + req.path;
    const operation = {
      patientId: req.patient?._id || null,
      actorUserId: req.actorId,
      key,
      route,
    };
    const requestHash = hashInput(req.body);

    // Returns the earlier result for this key, if there is one.
    async function findEarlier(dbSession) {
      // Someone who lost access must not see an old answer either.
      if (req.patient) await checkAccess(req, permission, dbSession);
      const earlier = await db.findOne("Operation", operation, dbSession);
      if (earlier && earlier.requestHash !== requestHash) {
        stopWithError(
          409,
          "IDEMPOTENCY_CONFLICT",
          "This key was used for different input.",
        );
      }
      return earlier;
    }

    async function save(dbSession) {
      const earlier = await findEarlier(dbSession);
      if (earlier) return { ...earlier, status: 200 };

      const response = await work(dbSession);
      await db.insert(
        "AuditEvent",
        {
          patientId: req.patient?._id,
          actorUserId: req.actorId,
          action: route,
          requestId: req.requestId,
        },
        dbSession,
      );
      return db.insert(
        "Operation",
        { ...operation, requestHash, status, response },
        dbSession,
      );
    }

    // An outside service can be slow, so ask it before the transaction starts.
    // An earlier result needs no service, and still works when that is down.
    if (prepare && !(await findEarlier())) await prepare();

    let result;
    try {
      result = await db.transaction(save);
    } catch (error) {
      if (error.code !== MONGO_DUPLICATE) throw error;
      // Two equal requests at the same moment: the other one was first.
      const earlier = await findEarlier();
      if (!earlier) throw error;
      result = { ...earlier, status: 200 };
    }
    sendData(req, res, present(result.response), result.status);
  };
}

function hashInput(body) {
  const text = JSON.stringify(sortNames(body));
  return createHash("sha256").update(text).digest("hex");
}

// { b: 1, a: 2 } and { a: 2, b: 1 } are the same input.
function sortNames(value) {
  if (Array.isArray(value)) return value.map(sortNames);
  if (!value || typeof value !== "object") return value;
  const names = Object.keys(value).sort();
  return Object.fromEntries(
    names.map((name) => [name, sortNames(value[name])]),
  );
}
