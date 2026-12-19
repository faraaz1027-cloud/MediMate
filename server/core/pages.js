// Loads a long list one page at a time. Every feature with a list uses this.
//
// The browser gets a "cursor" with each page, and sends it back for the next
// one. It says where the last page ended, so nothing is skipped or shown twice,
// also when something new is added in the meantime.
import { createHash } from "node:crypto";
import {
  createRequestChecks,
  readCursor,
  writeCursor,
} from "./request-checks.js";

export function createPageFinder({ db, parseId, stopWithError }) {
  const { readPageSize } = createRequestChecks(stopWithError);

  // `sortField`      the date that the list is sorted by
  // `isOldestFirst`  most lists show the newest first
  // `listKey`        names the list. Only needed when the filter changes by
  //                  itself, for example because it has the present time.
  async function findPage(req, model, filter, options = {}) {
    const { sortField = "createdAt", isOldestFirst = false } = options;
    const { listKey = JSON.stringify(filter) } = options;
    const limit = readPageSize(req);
    const direction = isOldestFirst ? 1 : -1;
    // A cursor makes no sense in another list, so it remembers which one.
    const list = createHash("sha256").update(listKey).digest("hex");

    const start = readStart(req, { list, sortField, direction });
    const found = await db.findMany(
      model,
      { ...filter, ...start },
      limit + 1, // one more than a page, to know whether the list goes on
      undefined,
      { [sortField]: direction, _id: direction },
    );
    const rows = found.slice(0, limit);
    const last = rows.at(-1);
    const nextCursor =
      found.length > limit
        ? writeCursor({ list, id: String(last._id), time: last[sortField] })
        : null;
    return { rows, meta: { limit, nextCursor } };
  }

  // Returns the extra filter for everything after the last page. Two records can
  // have the same time, and then their ID decides.
  function readStart(req, { list, sortField, direction }) {
    if (!req.query.cursor) return {};
    try {
      const cursor = readCursor(req.query.cursor);
      const time = new Date(cursor.time);
      if (cursor.list !== list || Number.isNaN(time.getTime())) {
        throw new Error("This cursor belongs to another list.");
      }
      const isAfter = direction === 1 ? "$gt" : "$lt";
      return {
        $or: [
          { [sortField]: { [isAfter]: time } },
          { [sortField]: time, _id: { [isAfter]: parseId(cursor.id) } },
        ],
      };
    } catch {
      return stopWithError(
        400,
        "INVALID_CURSOR",
        "Reload the list after changing its filters.",
      );
    }
  }

  return findPage;
}
