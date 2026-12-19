// Describes one kind of record for MongoDB. Every feature has a models.js that
// uses this.
import mongoose from "mongoose";

const { Schema } = mongoose;

// Short names for the field types that plain JavaScript does not have.
export const Id = Schema.Types.ObjectId; // points to another record
export const Decimal = Schema.Types.Decimal128; // an exact number, for amounts
export const Mixed = Schema.Types.Mixed; // any data, such as a copy of a record

// All models by name. Only database.js uses this.
export const models = {};

// `collection` is the name in MongoDB. `indexes` is a list of [fields, options].
// An index makes a search fast. With `unique` it also refuses a second record.
export function defineModel(name, collection, fields, indexes = []) {
  const schema = new Schema(
    {
      ...fields,
      schemaVersion: { type: Number, default: 1, immutable: true },
      // Goes up with every change, so two people cannot overwrite each other.
      revision: { type: Number, default: 0 },
    },
    // "throw" refuses a field that is not described. createdAt and updatedAt
    // are added by themselves.
    { timestamps: true, strict: "throw", collection },
  );
  for (const [indexFields, options] of indexes) {
    schema.index(indexFields, options);
  }
  models[name] = mongoose.models[name] || mongoose.model(name, schema);
}
