// A1: the status of a prescription, as a small coloured label.
import Badge from "../../shared/Badge.jsx";

export default function PrescriptionStatus({ prescription }) {
  const { status, currentVersionId, draftVersionId } = prescription;
  if (status === "archived") {
    // A draft that was deleted before it was confirmed has no versions left.
    const hasVersions = Boolean(currentVersionId || draftVersionId);
    return <Badge>{hasVersions ? "Archived" : "Deleted draft"}</Badge>;
  }
  if (draftVersionId) return <Badge tone="warning">Not confirmed</Badge>;
  return <Badge tone="good">Confirmed</Badge>;
}
