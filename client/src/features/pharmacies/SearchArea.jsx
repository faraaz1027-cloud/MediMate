// A4: where to search. Either the place of this device, or typed coordinates.
// Nothing is sent before the person presses Search.
import { useEffect, useRef, useState } from "react";
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import FilterChips from "../../shared/FilterChips.jsx";
import Notice from "../../shared/Notice.jsx";

// Four decimals is a place of about 10 metres.
const COORDINATE_DECIMALS = 4;
const LOCATION_TIMEOUT_MS = 8000;

const distanceOptions = [
  { value: "500", label: "500 m" },
  { value: "1000", label: "1 km" },
  { value: "2000", label: "2 km" },
  { value: "5000", label: "5 km" },
];

export default function SearchArea({ isSearching, onSearch }) {
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [radiusMeters, setRadiusMeters] = useState("1000");
  const [isTyping, setIsTyping] = useState(false);
  const [problem, setProblem] = useState("");
  const device = useDeviceLocation();

  const hasPlace = latitude !== "" && longitude !== "";

  function askToType(reason) {
    setProblem(reason);
    setIsTyping(true);
  }

  async function useDevice() {
    setProblem("");
    const place = await device.find();
    if (!place) {
      askToType("Your location is not available. Enter a place below.");
      return;
    }
    setLatitude(place.latitude.toFixed(COORDINATE_DECIMALS));
    setLongitude(place.longitude.toFixed(COORDINATE_DECIMALS));
    setIsTyping(false);
  }

  function search(event) {
    event.preventDefault();
    if (!hasPlace) {
      askToType("Choose where to search first.");
      return;
    }
    setProblem("");
    onSearch({
      latitude: Number(latitude).toFixed(COORDINATE_DECIMALS),
      longitude: Number(longitude).toFixed(COORDINATE_DECIMALS),
      radiusMeters,
    });
  }

  return (
    <form className="card" aria-label="Search for pharmacies" onSubmit={search}>
      <div className="search-area">
        <Button icon="map" isBusy={device.isFinding} onClick={useDevice}>
          {device.isFinding ? "Finding you" : "Use my location"}
        </Button>
        <FilterChips
          label="Distance"
          options={distanceOptions}
          value={radiusMeters}
          onChange={setRadiusMeters}
        />
        <Button kind="go" icon="search" type="submit" isBusy={isSearching}>
          Search
        </Button>
      </div>
      {problem && <Notice tone="warning">{problem}</Notice>}
      {hasPlace && !isTyping && (
        <p className="small" role="status">
          Your location is ready. Press Search.
        </p>
      )}
      {isTyping ? (
        <div className="field-pair">
          <Field label="Latitude">
            <input
              type="number"
              required
              step="any"
              min="-90"
              max="90"
              placeholder="23.7465"
              value={latitude}
              onChange={(event) => setLatitude(event.target.value)}
            />
          </Field>
          <Field label="Longitude">
            <input
              type="number"
              required
              step="any"
              min="-180"
              max="180"
              placeholder="90.3760"
              value={longitude}
              onChange={(event) => setLongitude(event.target.value)}
            />
          </Field>
        </div>
      ) : (
        <Button kind="quiet" onClick={() => setIsTyping(true)}>
          Enter coordinates instead
        </Button>
      )}
      <p className="fine-print">
        Search sends this place, to within about 10 metres, and the distance to
        a public OpenStreetMap service. Your name is not sent.
      </p>
    </form>
  );
}

// Asks the browser for the place of this device.
// `find` returns { latitude, longitude }, or null when it is not available.
function useDeviceLocation() {
  const [isFinding, setIsFinding] = useState(false);
  const isOnPage = useRef(true);

  useEffect(() => {
    isOnPage.current = true;
    return () => {
      isOnPage.current = false;
    };
  }, []);

  async function find() {
    if (!navigator.geolocation) return null;
    setIsFinding(true);
    const place = await new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => resolve(coords),
        () => resolve(null),
        { timeout: LOCATION_TIMEOUT_MS, maximumAge: 0 },
      );
    });
    if (isOnPage.current) setIsFinding(false);
    return place;
  }

  return { find, isFinding };
}
