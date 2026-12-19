// Finds the names of people, so that no page or report shows their ID number.

// Returns a function that gives the name for an ID. It gives null when there is
// no ID, which means that the app did something by itself.
export async function findNames(db, userIds, dbSession) {
  const ids = [...new Set(userIds.filter(Boolean).map(String))];
  const users = ids.length
    ? await db.findMany("User", { _id: { $in: ids } }, ids.length, dbSession)
    : [];
  const names = new Map(
    users.map((user) => [String(user._id), user.displayName]),
  );
  return (userId) =>
    userId ? names.get(String(userId)) || "Unknown user" : null;
}
