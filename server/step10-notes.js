// Two practice addresses from the first weeks of the course (Step 10). They only
// show that the page, the server and the database can talk to each other.
// MediMate does not use them, and they do not exist in production.
import express from "express";
import mongoose from "mongoose";

const TITLE_MAX_LENGTH = 120;

const noteSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: TITLE_MAX_LENGTH,
    },
  },
  { timestamps: true, collection: "notes" },
);
const Note =
  mongoose.models.DemoRecord || mongoose.model("DemoRecord", noteSchema);

export function installStep10Notes(app) {
  const readJson = express.json({ limit: "2kb" });
  for (const address of ["/api/notes", "/api/demo-records"]) {
    app.get(address, listNotes);
    app.post(address, readJson, addNote);
  }
}

async function listNotes(_req, res) {
  const newestFirst = { createdAt: -1, _id: -1 };
  res.json(await Note.find().sort(newestFirst).limit(100).lean());
}

async function addNote(req, res) {
  const title =
    typeof req.body?.title === "string" ? req.body.title.trim() : "";
  if (!title) {
    res.status(400).json({ error: "title is required and must be non-empty." });
    return;
  }
  if (title.length > TITLE_MAX_LENGTH) {
    const error = `title must not exceed ${TITLE_MAX_LENGTH} characters.`;
    res.status(400).json({ error });
    return;
  }
  const { _id, createdAt, updatedAt } = await Note.create({ title });
  res.status(201).json({ _id, id: _id, title, createdAt, updatedAt });
}
