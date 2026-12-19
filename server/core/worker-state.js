// Remembers where a background worker stopped, so that it goes on from there
// after a restart.
const MONGO_DUPLICATE = 11000;

// Returns the saved state of a worker, and creates it the first time.
export async function getWorkerState(db, name, firstState = {}) {
  const saved = await db.findOne("WorkerState", { name });
  if (saved) return saved;
  try {
    return await db.insert("WorkerState", { name, ...firstState });
  } catch (error) {
    if (error.code !== MONGO_DUPLICATE) throw error;
    // Two programs started at the same moment. The other one created it.
    return db.findOne("WorkerState", { name });
  }
}
