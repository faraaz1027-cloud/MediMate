// C1 Care team tasks: give, accept, finish and follow tasks, with handover notes
// and history. Owner: Sahir. Limits and steps are in rules.js.
import { isOwner } from "../../core/access.js";
import { findNames } from "../../core/people.js";
import { createPageFinder } from "../../core/pages.js";
import { createRequestChecks } from "../../core/request-checks.js";
import { findMissedDoses } from "../doses/dose-names.js";
import { mayReceiveTasks, queueTaskMessage } from "./messages.js";
import {
  ACTIVE_STATUSES,
  DESCRIPTION_MAX_LENGTH,
  MESSAGE_TRIES_MAX,
  NOTE_MAX_LENGTH,
  STEPS,
  TASK_SOURCES,
  TASK_STATUSES,
  TASK_TYPES,
  TITLE_MAX_LENGTH,
  UNSENT_STATUSES,
  isActive,
} from "./rules.js";

const ASSIGNEES_MAX = 100;

export function installTasks(patient, core, telegram) {
  const { db, now, csrf, requirePermission, saveOnce, stopWithError } = core;
  const { parseId, checkAllowedFields, readText, toPublic, sendData } = core;
  const { stopWithFieldError, checkRevision, checkQuery } =
    createRequestChecks(stopWithError);
  const findPage = createPageFinder(core);

  // --- Who may do what -------------------------------------------------------

  const isSame = (first, second) => String(first) === String(second);
  const isAssignee = (req, task) => isSame(task.assigneeUserId, req.actorId);
  // The owner and the person who made the task may change it.
  const isManager = (req, task) =>
    isOwner(req) || isSame(task.createdByUserId, req.actorId);
  const isParticipant = (req, task) =>
    isManager(req, task) || isAssignee(req, task);

  function stopBecauseForbidden(message) {
    stopWithError(403, "FORBIDDEN", message);
  }

  // A task can only go to someone who may see and change tasks.
  async function checkAssignee(req, userId, dbSession) {
    const isAllowed = await mayReceiveTasks(
      db,
      req.patient._id,
      userId,
      dbSession,
    );
    if (isAllowed) return;
    stopWithError(
      422,
      "ASSIGNEE_UNAUTHORIZED",
      "Choose an active caregiver with task permissions.",
      [
        {
          path: "assigneeUserId",
          message:
            "Choose the patient owner or an active caregiver with task.read and task.write.",
        },
      ],
    );
  }

  async function canSeeDoses(req) {
    if (isOwner(req)) return true;
    const grant = await db.findOne("AccessGrant", {
      patientId: req.patient._id,
      userId: req.actorId,
      revokedAt: null,
    });
    return Boolean(grant?.permissions.includes("dose.read"));
  }

  // --- Find and change -------------------------------------------------------

  async function findTask(req, dbSession) {
    const task = await db.findOne(
      "Task",
      { _id: parseId(req.params.taskId), patientId: req.patient._id },
      dbSession,
    );
    if (!task) stopWithError(404, "NOT_FOUND", "Record not found.");
    return task;
  }

  async function changeTask(req, task, changes, dbSession) {
    const changed = await db.update(
      "Task",
      {
        _id: task._id,
        patientId: req.patient._id,
        revision: req.body.expectedRevision,
      },
      changes,
      dbSession,
    );
    if (!changed) {
      stopWithError(409, "REVISION_CONFLICT", "Reload the task and retry.");
    }
    return changed;
  }

  // Adds one line to the history, with a copy of the task at that moment.
  async function addEvent(req, task, eventType, dbSession, details = {}) {
    return db.insert(
      "TaskEvent",
      {
        patientId: req.patient._id,
        taskId: task._id,
        actorUserId: req.actorId,
        eventType,
        occurredAt: now(),
        toStatus: task.status,
        snapshot: toPublic(task),
        ...details,
      },
      dbSession,
    );
  }

  async function sendMessage(task, event, dbSession) {
    await queueTaskMessage(db, task, event, telegram, dbSession, now);
  }

  // A new person, or a new round, starts with "not seen" again. The number goes
  // up, so that an old message can never count for the new round.
  const startNewRound = (task) => ({
    assignmentGeneration: (task.assignmentGeneration || 0) + 1,
    acknowledgedAt: null,
    acknowledgedByUserId: null,
  });

  // A4 uses this too, when someone has to collect a refill.
  async function createTask(req, fields, note, dbSession) {
    await checkAssignee(req, fields.assigneeUserId, dbSession);
    const task = await db.insert(
      "Task",
      {
        ...fields,
        patientId: req.patient._id,
        createdByUserId: req.actorId,
        status: "open",
        assignmentGeneration: 0,
      },
      dbSession,
    );
    const event = await addEvent(req, task, "created", dbSession, {
      text: note,
    });
    if (note) await addNote(req, task, note, dbSession);
    await sendMessage(task, event, dbSession);
    return toPublic(task);
  }

  async function addNote(req, task, text, dbSession) {
    return db.insert(
      "TaskNote",
      {
        patientId: req.patient._id,
        taskId: task._id,
        authorUserId: req.actorId,
        text,
        deletedAt: null,
      },
      dbSession,
    );
  }

  // --- Read the request ------------------------------------------------------

  // Accepts only a complete moment in UTC, such as "2026-12-17T14:07:00.000Z".
  function readDueDate(value) {
    const pattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
    const date = new Date(value);
    const isReal =
      pattern.test(value) &&
      !Number.isNaN(date.getTime()) &&
      // 31 February would silently become 3 March.
      date.toISOString().slice(0, 19) === value.slice(0, 19);
    if (!isReal) stopWithFieldError("dueAtUTC", "Enter a valid UTC due date.");
    return date;
  }

  const readTitle = (value) => readText(value, "title", TITLE_MAX_LENGTH);
  const readNote = (value, path) => readText(value, path, NOTE_MAX_LENGTH);
  const readDescription = (value) =>
    readText(value, "description", DESCRIPTION_MAX_LENGTH);

  // Adds the name of the assignee. An automatic task also gets its missed dose,
  // so the page can say which medicine it is about. Someone who may not see
  // doses does not get the name of the medicine.
  async function describeTasks(req, tasks) {
    const nameOf = await findNames(
      db,
      tasks.map((task) => task.assigneeUserId),
    );
    const missedDoses = (await canSeeDoses(req))
      ? await findMissedDoses(
          db,
          req.patient._id,
          tasks.map((task) => task.followupId),
        )
      : new Map();
    return tasks.map((task) => ({
      ...toPublic(task),
      assigneeName: nameOf(task.assigneeUserId),
      missedDose: missedDoses.get(String(task.followupId)) || null,
    }));
  }

  // --- Read tasks ------------------------------------------------------------

  // Everyone who can get a task: the owner, and caregivers with both rights.
  patient.get(
    "/task-assignees",
    requirePermission("task.write"),
    async (req, res) => {
      const grants = await db.findMany(
        "AccessGrant",
        { patientId: req.patient._id, revokedAt: null },
        ASSIGNEES_MAX + 1,
      );
      if (grants.length > ASSIGNEES_MAX) {
        stopWithError(
          422,
          "ASSIGNEE_LIMIT",
          "Review assignee pagination with the project owner.",
        );
      }
      const canDoTasks = ({ permissions }) =>
        permissions.includes("task.read") && permissions.includes("task.write");
      const userIds = [
        req.patient.ownerUserId,
        ...grants.filter(canDoTasks).map((grant) => grant.userId),
      ];
      const nameOf = await findNames(db, userIds);
      const people = userIds.map((userId) => ({
        id: String(userId),
        displayName: nameOf(userId),
      }));
      sendData(req, res, people);
    },
  );

  patient.get("/tasks", requirePermission("task.read"), async (req, res) => {
    checkQuery(req, ["status", "assigneeUserId", "source", "limit", "cursor"]);
    const { status, assigneeUserId, source } = req.query;
    const filter = { patientId: req.patient._id };

    if (status === "active") {
      filter.status = { $in: ACTIVE_STATUSES };
    } else if (TASK_STATUSES.includes(status)) {
      filter.status = status;
    } else if (status) {
      stopWithError(400, "INVALID_QUERY", "Unknown status.");
    }
    if (assigneeUserId) {
      filter.assigneeUserId =
        assigneeUserId === "me" ? req.actorId : parseId(assigneeUserId);
    }
    // Automatic tasks are kept apart, so they do not hide what people made.
    if (source && !TASK_SOURCES.includes(source)) {
      stopWithError(400, "INVALID_QUERY", "Unknown source.");
    }
    if (source) {
      filter.followupId = source === "person" ? null : { $ne: null };
    }

    const { rows, meta } = await findPage(req, "Task", filter);
    sendData(req, res, await describeTasks(req, rows), 200, meta);
  });

  patient.get(
    "/tasks/:taskId",
    requirePermission("task.read"),
    async (req, res) => {
      const task = await findTask(req);
      const [described] = await describeTasks(req, [task]);
      const nameOf = await findNames(db, [task.acknowledgedByUserId]);
      sendData(req, res, {
        ...described,
        acknowledgedByName: nameOf(task.acknowledgedByUserId),
      });
    },
  );

  patient.get(
    "/tasks/:taskId/history",
    requirePermission("task.read"),
    async (req, res) => {
      checkQuery(req, ["limit", "cursor"]);
      const task = await findTask(req);
      const { rows, meta } = await findPage(req, "TaskEvent", {
        patientId: req.patient._id,
        taskId: task._id,
      });
      const nameOf = await findNames(
        db,
        rows.flatMap((event) => [
          event.actorUserId,
          event.snapshot?.assigneeUserId,
        ]),
      );
      const events = rows.map((event) => {
        const data = toPublic(event);
        const assigneeId = event.snapshot?.assigneeUserId;
        if (assigneeId) data.snapshot.assigneeName = nameOf(assigneeId);
        return { ...data, actorName: nameOf(event.actorUserId) };
      });
      sendData(req, res, events, 200, meta);
    },
  );

  // --- Create and change tasks -----------------------------------------------

  patient.post(
    "/tasks",
    csrf,
    requirePermission("task.write"),
    async (req, res) => {
      const body = checkAllowedFields(
        req.body,
        [
          "title",
          "description",
          "assigneeUserId",
          "type",
          "dueAtUTC",
          "handoverNote",
        ],
        ["title", "assigneeUserId", "type"],
      );
      if (!TASK_TYPES.includes(body.type)) {
        stopWithFieldError("type", "Choose a task type.");
      }
      const fields = {
        title: readTitle(body.title),
        assigneeUserId: parseId(body.assigneeUserId),
        type: body.type,
      };
      if (body.description !== undefined) {
        fields.description = readDescription(body.description);
      }
      if (body.dueAtUTC !== undefined) {
        fields.dueAtUTC = readDueDate(body.dueAtUTC);
      }
      const note =
        body.handoverNote === undefined
          ? undefined
          : readNote(body.handoverNote, "handoverNote");
      await saveOnce(req, res, "task.write", (dbSession) =>
        createTask(req, fields, note, dbSession),
      );
    },
  );

  patient.patch(
    "/tasks/:taskId",
    csrf,
    requirePermission("task.write"),
    async (req, res) => {
      const editable = ["title", "description", "assigneeUserId", "dueAtUTC"];
      const body = checkAllowedFields(
        req.body,
        ["expectedRevision", ...editable],
        ["expectedRevision"],
      );
      checkRevision(body.expectedRevision);
      if (editable.every((name) => body[name] === undefined)) {
        stopWithFieldError("title", "Change at least one field.");
      }

      const changes = {};
      if (body.title !== undefined) changes.title = readTitle(body.title);
      if (body.description !== undefined) {
        changes.description =
          body.description === "" ? "" : readDescription(body.description);
      }
      if (body.assigneeUserId !== undefined) {
        changes.assigneeUserId = parseId(body.assigneeUserId);
      }
      if (body.dueAtUTC !== undefined) {
        // null removes the due date.
        changes.dueAtUTC =
          body.dueAtUTC === null ? null : readDueDate(body.dueAtUTC);
      }
      await saveOnce(
        req,
        res,
        "task.write",
        (dbSession) => editTask(req, changes, dbSession),
        200,
      );
    },
  );

  async function editTask(req, changes, dbSession) {
    const task = await findTask(req, dbSession);
    if (!isManager(req, task)) {
      stopBecauseForbidden(
        "Only the creator or patient owner may edit or reassign this task.",
      );
    }
    if (!isActive(task)) {
      stopWithError(
        409,
        "INVALID_TRANSITION",
        "Reopen a completed task before editing.",
      );
    }
    const assigneeId = changes.assigneeUserId || task.assigneeUserId;
    await checkAssignee(req, assigneeId, dbSession);

    const isReassigned = !isSame(assigneeId, task.assigneeUserId);
    const allChanges = isReassigned
      ? { ...changes, status: "open", ...startNewRound(task) }
      : changes;
    const changed = await changeTask(req, task, allChanges, dbSession);
    const eventType = isReassigned ? "assigned" : "edited";
    const event = await addEvent(req, changed, eventType, dbSession, {
      fromStatus: task.status,
    });
    if (isReassigned) await sendMessage(changed, event, dbSession);
    return toPublic(changed);
  }

  // Accept, finish or open again. See STEPS in rules.js.
  patient.post(
    "/tasks/:taskId/transitions",
    csrf,
    requirePermission("task.write"),
    async (req, res) => {
      const names = ["expectedRevision", "action"];
      const body = checkAllowedFields(req.body, names, names);
      checkRevision(body.expectedRevision);
      if (!Object.hasOwn(STEPS, body.action)) {
        stopWithFieldError("action", "Choose accept, complete or reopen.");
      }
      await saveOnce(
        req,
        res,
        "task.write",
        (dbSession) => moveTask(req, body.action, dbSession),
        200,
      );
    },
  );

  async function moveTask(req, action, dbSession) {
    const task = await findTask(req, dbSession);
    const step = STEPS[action];
    const isReopening = action === "reopen";
    const isAllowed = isReopening
      ? isManager(req, task)
      : isOwner(req) || isAssignee(req, task);
    if (!isAllowed) stopBecauseForbidden("This task action is not permitted.");
    if (task.status !== step.from) {
      stopWithError(
        409,
        "INVALID_TRANSITION",
        `Cannot ${action} a ${task.status} task.`,
      );
    }
    await checkAssignee(req, task.assigneeUserId, dbSession);

    const changes = {
      status: step.to,
      ...(isReopening && startNewRound(task)),
    };
    const changed = await changeTask(req, task, changes, dbSession);
    const event = await addEvent(req, changed, step.event, dbSession, {
      fromStatus: task.status,
    });
    if (isReopening) await sendMessage(changed, event, dbSession);
    return toPublic(changed);
  }

  // "I have seen this". Only the assignee can say so, and only once.
  patient.post(
    "/tasks/:taskId/acknowledgements",
    csrf,
    requirePermission("task.write"),
    async (req, res) => {
      const names = ["expectedRevision"];
      const body = checkAllowedFields(req.body, names, names);
      checkRevision(body.expectedRevision);
      await saveOnce(
        req,
        res,
        "task.write",
        (dbSession) => markAsSeen(req, dbSession),
        200,
      );
    },
  );

  async function markAsSeen(req, dbSession) {
    const task = await findTask(req, dbSession);
    if (!isAssignee(req, task)) {
      stopBecauseForbidden(
        "Only the current assignee may acknowledge this task.",
      );
    }
    if (!isActive(task)) {
      stopWithError(409, "INVALID_TRANSITION", "This task is not active.");
    }
    if (task.acknowledgedAt) {
      stopWithError(
        409,
        "ALREADY_ACKNOWLEDGED",
        "This assignment was already acknowledged.",
      );
    }
    const seen = { acknowledgedAt: now(), acknowledgedByUserId: req.actorId };
    const changed = await changeTask(req, task, seen, dbSession);
    await db.insert(
      "Acknowledgement",
      {
        patientId: req.patient._id,
        taskId: changed._id,
        generation: changed.assignmentGeneration || 0,
        userId: req.actorId,
        acknowledgedAt: changed.acknowledgedAt,
        mechanism: "authenticated_app",
      },
      dbSession,
    );
    await addEvent(req, changed, "acknowledged", dbSession);
    return toPublic(changed);
  }

  // --- Handover notes --------------------------------------------------------

  patient.get(
    "/tasks/:taskId/notes",
    requirePermission("task.read"),
    async (req, res) => {
      checkQuery(req, ["limit", "cursor"]);
      const task = await findTask(req);
      const { rows, meta } = await findPage(req, "TaskNote", {
        patientId: req.patient._id,
        taskId: task._id,
        deletedAt: null,
      });
      const nameOf = await findNames(
        db,
        rows.map((note) => note.authorUserId),
      );
      const notes = rows.map((note) => ({
        ...toPublic(note),
        authorName: nameOf(note.authorUserId),
      }));
      sendData(req, res, notes, 200, meta);
    },
  );

  patient.post(
    "/tasks/:taskId/notes",
    csrf,
    requirePermission("task.write"),
    async (req, res) => {
      const body = checkAllowedFields(req.body, ["text"], ["text"]);
      const text = readNote(body.text, "text");
      await saveOnce(req, res, "task.write", async (dbSession) => {
        const task = await findTask(req, dbSession);
        if (!isParticipant(req, task)) {
          stopBecauseForbidden(
            "Only task participants may add handover notes.",
          );
        }
        const note = await addNote(req, task, text, dbSession);
        await addEvent(req, task, "note", dbSession, { text });
        return toPublic(note);
      });
    },
  );

  patient.patch(
    "/tasks/:taskId/notes/:noteId",
    csrf,
    requirePermission("task.write"),
    async (req, res) => {
      const names = ["expectedRevision", "text"];
      const body = checkAllowedFields(req.body, names, names);
      checkRevision(body.expectedRevision);
      const text = readNote(body.text, "text");
      await saveOnce(
        req,
        res,
        "task.write",
        (dbSession) => changeNote(req, { text }, "note_edited", dbSession),
        200,
      );
    },
  );

  // A deleted note disappears from the list, but its record and history stay.
  patient.delete(
    "/tasks/:taskId/notes/:noteId",
    csrf,
    requirePermission("task.write"),
    async (req, res) => {
      const names = ["expectedRevision"];
      const body = checkAllowedFields(req.body, names, names);
      checkRevision(body.expectedRevision);
      const changes = { deletedAt: now() };
      await saveOnce(
        req,
        res,
        "task.write",
        (dbSession) => changeNote(req, changes, "note_deleted", dbSession),
        200,
      );
    },
  );

  async function changeNote(req, changes, eventType, dbSession) {
    const task = await findTask(req, dbSession);
    const note = await db.findOne(
      "TaskNote",
      {
        _id: parseId(req.params.noteId),
        patientId: req.patient._id,
        taskId: task._id,
      },
      dbSession,
    );
    if (!note) stopWithError(404, "NOT_FOUND", "Note not found.");
    if (!isSame(note.authorUserId, req.actorId)) {
      stopBecauseForbidden("Only the note author may edit or delete it.");
    }
    const changed = await db.update(
      "TaskNote",
      { _id: note._id, revision: req.body.expectedRevision, deletedAt: null },
      changes,
      dbSession,
    );
    if (!changed) {
      stopWithError(
        409,
        "REVISION_CONFLICT",
        "Reload the task notes before changing this note.",
      );
    }
    await db.insert(
      "TaskEvent",
      {
        patientId: req.patient._id,
        taskId: task._id,
        actorUserId: req.actorId,
        eventType,
        noteId: note._id,
        previousText: note.text,
        text: changes.text,
        occurredAt: now(),
        snapshot: toPublic(note),
      },
      dbSession,
    );
    return toPublic(changed);
  }

  // --- Telegram messages about a task ----------------------------------------

  patient.get(
    "/tasks/:taskId/notifications",
    requirePermission("task.read"),
    async (req, res) => {
      checkQuery(req, ["limit", "cursor"]);
      const task = await findTask(req);
      const { rows, meta } = await findPage(req, "NotificationJob", {
        patientId: req.patient._id,
        taskId: task._id,
      });
      const messages = await Promise.all(rows.map(describeMessage));
      sendData(req, res, messages, 200, {
        ...meta,
        telegramConfigured: telegram.enabled,
      });
    },
  );

  // Leaves out everything about the Telegram account itself.
  async function describeMessage(message) {
    const attempts = await db.findMany(
      "NotificationAttempt",
      { jobId: message._id },
      MESSAGE_TRIES_MAX,
    );
    return {
      id: String(message._id),
      recipientId: String(message.recipientId),
      generation: message.generation,
      status: message.status,
      errorCode: message.errorCode,
      attemptCount: message.attemptCount,
      createdAt: message.createdAt,
      attempts: attempts.map((attempt) => ({
        id: String(attempt._id),
        attemptNumber: attempt.attemptNumber,
        status: attempt.status,
        attemptedAt: attempt.attemptedAt,
        errorCode: attempt.errorCode,
      })),
    };
  }

  patient.post(
    "/tasks/:taskId/notifications/:jobId/retry",
    csrf,
    requirePermission("task.write"),
    async (req, res) => {
      checkAllowedFields(req.body, []);
      if (!telegram.enabled) {
        stopWithError(
          503,
          "TELEGRAM_NOT_CONFIGURED",
          "Telegram is not configured.",
        );
      }
      await saveOnce(
        req,
        res,
        "task.write",
        (dbSession) => sendMessageAgain(req, dbSession),
        200,
      );
    },
  );

  async function sendMessageAgain(req, dbSession) {
    const task = await findTask(req, dbSession);
    if (!isParticipant(req, task)) {
      stopBecauseForbidden("Only task participants may retry a notice.");
    }
    const message = await db.findOne(
      "NotificationJob",
      {
        _id: parseId(req.params.jobId),
        taskId: task._id,
        patientId: req.patient._id,
      },
      dbSession,
    );
    if (!message) stopWithError(404, "NOT_FOUND", "Record not found.");
    if (!canBeSentAgain(message, task)) {
      stopWithError(
        409,
        "RETRY_NOT_ALLOWED",
        "Only a definitively unsent current notice can be retried, up to three attempts. Unknown outcomes are not resent.",
      );
    }
    await checkAssignee(req, message.recipientId, dbSession);
    const link = await db.findOne(
      "ChannelLink",
      { userId: message.recipientId, revokedAt: null },
      dbSession,
    );
    if (!link) {
      stopWithError(
        409,
        "NOT_LINKED",
        "The assignee must link and consent to Telegram first.",
      );
    }
    const changed = await db.update(
      "NotificationJob",
      { _id: message._id, revision: message.revision, status: message.status },
      {
        status: "pending",
        errorCode: null,
        channelLinkId: link._id,
        channelRevision: link.revision,
        runAtUTC: now(),
      },
      dbSession,
    );
    if (!changed) {
      stopWithError(
        409,
        "REVISION_CONFLICT",
        "Refresh notifications and retry.",
      );
    }
    return { id: String(changed._id), status: changed.status };
  }

  function canBeSentAgain(message, task) {
    const isStillNeeded = isActive(task) && !task.acknowledgedAt;
    const isForThisRound =
      isSame(message.recipientId, task.assigneeUserId) &&
      message.generation === (task.assignmentGeneration || 0);
    return (
      UNSENT_STATUSES.includes(message.status) &&
      message.attemptCount < MESSAGE_TRIES_MAX &&
      isStillNeeded &&
      isForThisRound
    );
  }

  return { createTask, readDueDate };
}
