// A4: the pharmacy that the patient chose.
import Notice from "../../shared/Notice.jsx";
import MapCredit from "./MapCredit.jsx";
import PlaceDetails from "./PlaceDetails.jsx";

export default function PreferredPharmacy({ preference }) {
  const { listingSnapshot: place, stale: isOld } = preference;
  return (
    <section className="card" aria-label="Preferred pharmacy">
      <div>
        <p className="small">Preferred pharmacy</p>
        <h3 className="section-title">{place.name}</h3>
      </div>
      <PlaceDetails place={place} />
      <MapCredit retrievedAt={preference.retrievedAt} />
      {isOld && (
        <Notice tone="info">
          These details are more than a day old. Search again and set it as
          preferred before you send someone there.
        </Notice>
      )}
    </section>
  );
}
