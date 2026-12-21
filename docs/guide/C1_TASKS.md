# C1 Care team tasks

Owner: Sahir.

**What it does.** People give each other tasks, leave handover notes and see what happened.
The app also makes a task by itself for every missed dose. A short Telegram message can
tell someone that there is a task.

## Files, in reading order

| Client (`client/src/features/tasks`) | Job |
|---|---|
| `TasksPage.jsx`, `TaskList.jsx` | All tasks, in two groups: made by people, and made for missed doses |
| `NewTask.jsx`, `TaskForm.jsx` | Add a task. The same form changes one |
| `TaskDetails.jsx`, `TaskFacts.jsx`, `TaskActions.jsx` | One task and its next step |
| `TaskNotes.jsx`, `NoteForm.jsx` | Handover notes |
| `TaskHistory.jsx`, `TaskMessage.jsx` | What happened, and the Telegram line |
| `TelegramPage.jsx` | Connect your own Telegram |
| `taskText.js`, `limits.js` | The words, and the longest lengths |

| Server | Job |
|---|---|
| `server/features/tasks/routes.js` | All web addresses for tasks, notes and history |
| `server/features/tasks/rules.js` | Limits, and which steps a task may take |
| `server/features/tasks/messages.js` | Sends the Telegram messages, one by one |
| `server/features/tasks/telegram-links.js` | Connects a Telegram account |
| `server/features/tasks/models.js` | What is saved in the database |

**Saved in:** `Task`, `TaskNote`, `TaskEvent` (history), `NotificationJob` and `ChannelLink`.

## To change this, open that

| Change | File |
|---|---|
| The longest title | `TITLE_MAX_LENGTH` in `limits.js`, and in `rules.js` on the server |
| The words for a status or for the history | `taskText.js` |
| The title of an automatic task | `getTaskTitle` in `taskText.js` |
| The reason why a message was not sent | `client/src/shared/telegramText.js` |

## Questions you may get

- **What is the difference between seen, accepted and done?** Seen means the person has read it. Accepted means they will do it. Done means it is finished. A sent message proves none of these.
- **Why do automatic tasks say "Check Cetirizine, 10:00 PM"?** They are all saved with the same title. The server adds the medicine and time of the missed dose when it sends the list.
- **Can everyone see that medicine?** No. Without the right to view doses, the person gets the general title.
- **Who can change a note?** Only its author. The history keeps the earlier text.
