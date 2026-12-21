// A3 Stock and refill lists: limits, allowed values, and reading an amount.
// Owner: Sadat.
import { UNITS } from "../prescriptions/rules.js";
import { toMicros } from "./ledger.js";

export const NOTE_MAX_LENGTH = 500;
export const LIST_ITEMS_MAX = 50;
export const PENDING_DOSES_SHOWN = 20;
export const SCHEDULES_MAX = 100;
export const PLANNED_DOSES_MAX = 2000;

// What a person can record. Doses (C2) add their own reasons by themselves.
export const REASONS = ["opening", "refill", "correction"];

export const LIST_STATUSES = ["open", "completed"];
export const ITEM_STATES = ["needed", "collected"];

// An amount in millionths is a BigInt. That is why these say 0n and not 0.
export const isZeroOrMore = (amount) => amount >= 0n;
export const isMoreThanZero = (amount) => amount > 0n;
export const isNotZero = (amount) => amount !== 0n;

export function createStockChecks(stopWithError) {
  // The buttons of a refill list show the main message, so it has the reason too.
  function stopWithFieldError(path, message) {
    stopWithError(422, "VALIDATION_ERROR", message, [{ path, message }]);
  }

  function stopBecauseChanged() {
    stopWithError(
      409,
      "REVISION_CONFLICT",
      "Reload inventory or the checklist and try again.",
    );
  }

  // Returns the amount in millionths. `isAllowed` is one of the three above.
  function readAmount(value, path, isAllowed) {
    const amount = toMicros(value);
    if (amount === null || !isAllowed(amount)) {
      stopWithFieldError(
        path,
        "Enter a valid decimal quantity with up to six decimal places.",
      );
    }
    return amount;
  }

  function readUnit(unit) {
    if (!UNITS.includes(unit)) {
      stopWithFieldError("stockUnit", "Choose a supported stock unit.");
    }
    return unit;
  }

  // The browser sends the revision it last saw, or null when there was nothing.
  function checkUnchanged(expectedRevision, record) {
    if (expectedRevision !== (record?.revision ?? null)) stopBecauseChanged();
  }

  return {
    stopWithFieldError,
    stopBecauseChanged,
    readAmount,
    readUnit,
    checkUnchanged,
  };
}
