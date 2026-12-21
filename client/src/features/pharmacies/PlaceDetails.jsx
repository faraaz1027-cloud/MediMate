// A4: the address, phone number and opening hours of a pharmacy, and its map.
// The map often misses some of these. What is missing is left out.
import ExternalLink from "../../shared/ExternalLink.jsx";
import Icon from "../../shared/Icon.jsx";

export default function PlaceDetails({ place }) {
  const { address, phone, openingHours, listingUrl } = place;
  return (
    <div className="place-details">
      {address && <p className="text">{address}</p>}
      {openingHours && (
        <p className="text">
          <Icon name="clock" size={16} /> {openingHours}
        </p>
      )}
      <div className="button-row">
        {phone && (
          <a className="text-link" href={"tel:" + phone.replace(/[^\d+]/g, "")}>
            <Icon name="phone" size={16} />
            {phone}
          </a>
        )}
        <ExternalLink href={listingUrl}>Open map</ExternalLink>
      </div>
    </div>
  );
}
