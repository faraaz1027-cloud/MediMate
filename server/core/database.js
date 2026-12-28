// The only file that talks to MongoDB. Features call these functions with the name
// of a model, such as db.findOne("CabinetItem", { _id: medicineId }).
//
// `dbSession` is the current transaction. Pass it along inside saveOnce, so that
// everything is saved together, or nothing at all.
import mongoose from "mongoose";
import { models } from "./define-model.js";
import "./models.js";
import "../features/account/models.js";
import "../features/prescriptions/models.js";
import "../features/schedules/models.js";
import "../features/stock/models.js";
import "../features/pharmacies/models.js";
import "../features/cabinet/models.js";
import "../features/label-info/models.js";
import "../features/ingredient-check/models.js";
import "../features/ask/models.js";
import "../features/tasks/models.js";
import "../features/doses/models.js";
import "../features/missed-doses/models.js";
import "../features/reports/models.js";

const NEWEST_FIRST = { createdAt: -1, _id: -1 };

export const db = {
  // Creates the collections and indexes. Runs once, when the server starts.
  async init() {
    await Promise.all(Object.values(models).map((model) => model.init()));
  },

  // --- Read ---

  // Returns one record, or null.
  async findOne(name, filter, dbSession) {
    return models[name]
      .findOne(filter)
      .session(dbSession || null)
      .lean();
  },

  // Returns at most `limit` records.
  async findMany(name, filter, limit, dbSession, sort = NEWEST_FIRST) {
    return models[name]
      .find(filter)
      .session(dbSession || null)
      .sort(sort)
      .limit(limit)
      .lean();
  },

  async count(name, filter) {
    return models[name].countDocuments(filter);
  },

  // --- Change ---

  async insert(name, record, dbSession) {
    const [saved] = await models[name].create([record], { session: dbSession });
    return saved.toObject();
  },

  async insertMany(name, records, dbSession) {
    return models[name].insertMany(records, { session: dbSession });
  },

  // Changes one record and returns it, or null when nothing matches. Put the
  // expected `revision` in the filter: then a record that someone else changed
  // in the meantime does not match.
  async update(name, filter, changes, dbSession) {
    return models[name]
      .findOneAndUpdate(
        filter,
        { $set: changes, $inc: { revision: 1 } },
        { returnDocument: "after", session: dbSession },
      )
      .lean();
  },

  async updateMany(name, filter, changes, dbSession) {
    return models[name].updateMany(
      filter,
      { $set: changes, $inc: { revision: 1 } },
      { session: dbSession },
    );
  },

  async remove(name, filter, dbSession) {
    await models[name].deleteMany(filter).session(dbSession || null);
  },

  // --- Together ---

  // Runs `work` as one transaction. If any step fails, MongoDB undoes them all.
  async transaction(work) {
    return mongoose.connection.transaction(work);
  },

  // Makes two transactions that use the same record wait for each other, also
  // when they do not change it. One of them then starts again.
  async fence(name, filter, dbSession) {
    return models[name].updateOne(
      filter,
      { $inc: { scheduleFence: 1 } },
      { session: dbSession },
    );
  },

  // --- One special search ---

  // A3: counted medicines at or below their warning, with their cabinet record.
  async lowStock(patientId, limit, dbSession) {
    return models.InventorySettings.aggregate([
      {
        $match: {
          patientId,
          opened: true,
          $expr: { $lte: ["$balanceMicros", "$thresholdMicros"] },
        },
      },
      {
        $lookup: {
          from: "cabinetItems",
          localField: "cabinetItemId",
          foreignField: "_id",
          as: "cabinet",
        },
      },
      { $unwind: "$cabinet" },
      {
        $match: { "cabinet.patientId": patientId, "cabinet.status": "active" },
      },
      { $sort: { _id: 1 } },
      { $limit: limit },
    ]).session(dbSession || null);
  },
};
