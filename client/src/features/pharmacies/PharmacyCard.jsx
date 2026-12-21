// A4: one pharmacy. Closed, it shows its name and distance.
import { useState } from "react";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import Icon from "../../shared/Icon.jsx";
import PlaceDetails from "./PlaceDetails.jsx";

const METERS_PER_KM = 1000;

export default function PharmacyCard({
  pharmacy,
  isPreferred,
  canChoose,
  isSaving,
  onChoose,
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <section className="place-card" aria-label={pharmacy.name}>
      <button
        type="button"
        className="place-card-head"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="row-text">
          <strong>{pharmacy.name}</strong>
          <span>{formatDistance(pharmacy.distanceMeters)} away</span>
        </span>
        {isPreferred && <Badge tone="good">Preferred</Badge>}
        <Icon name={isOpen ? "chevron-down" : "chevron-right"} size={18} />
      </button>
      {isOpen && (
        <div className="place-card-body">
          <PlaceDetails place={pharmacy} />
          {canChoose && !isPreferred && (
            <Button isBusy={isSaving} onClick={onChoose}>
              Set as preferred
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

// "74 m" or "1.2 km", in a straight line
function formatDistance(meters) {
  if (meters < METERS_PER_KM) return `${meters} m`;
  return `${(meters / METERS_PER_KM).toFixed(1)} km`;
}
