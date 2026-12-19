// A4: asks OpenStreetMap for pharmacies, through its free search "Overpass".
// Owner: Sadat.
//
// Overpass is run by volunteers, so the app is careful with it. It remembers
// answers for a few minutes, asks one question at a time, and stops after a fixed
// number a day. Only a rounded place and a distance are sent. Nothing about the
// patient leaves this server.
import { PHARMACIES_SHOWN, isArea, isLatitude, isLongitude } from "./rules.js";

export const overpassUrl = "https://overpass-api.de/api/interpreter";

// Three servers with the same map. When one is busy, the next one is tried.
export const overpassUrls = [
  overpassUrl,
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

const ANSWER_KEPT_MS = 5 * 60000;
const ANSWERS_KEPT_MAX = 100;
const PAUSE_WHEN_BUSY_MS = 60000;
const ANSWER_MAX_BYTES = 1024 * 1024;
const PLACES_MAX = 300;
const BUSY_STATUSES = [406, 429];
const PLACE_TYPES = ["node", "way", "relation"];

// --- Search --------------------------------------------------------------------

// The tests give their own fetch and clock, and shorter times.
export function createOverpass({
  fetchImpl = fetch,
  clock = () => Date.now(),
  // A busy server can need more than 10 seconds.
  timeoutMs = 15000,
  spacingMs = 1000,
  dailyLimit = 75,
  urls = overpassUrls,
} = {}) {
  const savedAnswers = new Map();
  let running = null; // the search that is busy now: { key, answer }
  let lastStart = -Infinity;
  let pausedUntil = 0;
  let today = "";
  let searchesToday = 0;

  async function search(latitude, longitude, radiusMeters) {
    if (!isArea({ latitude, longitude, radiusMeters })) {
      throw new Error("Invalid area.");
    }
    // Four decimals is about 11 metres. More would say too much about a home.
    const lat = latitude.toFixed(4);
    const lon = longitude.toFixed(4);
    const key = `${radiusMeters},${lat},${lon}`;

    const saved = savedAnswers.get(key);
    if (saved?.expiresAt > clock()) return saved.answer;
    // Two people with the same question get the same answer.
    if (running?.key === key) return running.answer;

    countSearch();
    const center = { latitude: Number(lat), longitude: Number(lon) };
    running = { key, answer: findAnswer(key, { ...center, radiusMeters }) };
    try {
      const answer = await running.answer;
      saveAnswer(key, answer);
      return answer;
    } finally {
      running = null;
    }
  }

  // Stops when Overpass should have a rest.
  function countSearch() {
    const time = clock();
    const day = new Date(time).toISOString().slice(0, 10);
    if (day !== today) {
      today = day;
      searchesToday = 0;
    }
    const mustWait =
      running || time < pausedUntil || time - lastStart < spacingMs;
    if (mustWait || searchesToday >= dailyLimit) {
      throw new Error("Overpass temporarily unavailable.");
    }
    searchesToday += 1;
    lastStart = time;
  }

  // `area` is the same place as `center`, written as "radius,latitude,longitude".
  async function findAnswer(area, center) {
    const { result, sourceUrl } = await askServers(area);
    const places = result.elements
      .map((place) => readPharmacy(place, center))
      .filter(Boolean);
    // The same place can be in the answer twice.
    const unique = new Map(
      places.map((place) => [place.externalPlaceKey, place]),
    );
    const nearestFirst = [...unique.values()].sort(
      (first, second) =>
        first.distanceMeters - second.distanceMeters ||
        first.externalPlaceKey.localeCompare(second.externalPlaceKey),
    );
    const isCutOff = result.elements.length > PLACES_MAX;
    return {
      sourceUrl,
      retrievedAt: new Date(clock()).toISOString(),
      dataTimestamp: readMapTime(result),
      listings: nearestFirst.slice(0, PHARMACIES_SHOWN),
      limited: isCutOff || nearestFirst.length > PHARMACIES_SHOWN,
    };
  }

  // Tries the servers one by one, until one gives an answer.
  async function askServers(area) {
    const errors = [];
    for (const url of urls) {
      try {
        return { result: await askServer(url, area), sourceUrl: url };
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.every((error) => error.isBusy)) {
      pausedUntil = clock() + PAUSE_WHEN_BUSY_MS;
    }
    throw errors.at(-1);
  }

  async function askServer(url, area) {
    // One more than the maximum, to know whether there are more.
    const query = `[out:json][timeout:7][maxsize:16777216];nwr(around:${area})["amenity"="pharmacy"];out body center ${PLACES_MAX + 1};`;
    const response = await fetchImpl(url, {
      method: "POST",
      body: new URLSearchParams({ data: query }),
      headers: {
        Accept: "application/json",
        // Overpass asks every program to say what it is.
        "User-Agent":
          "MediMate-A4/1.0 (+https://github.com/faraaz1027-cloud/MediMate)",
      },
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      const error = new Error("Overpass response unavailable.");
      error.isBusy = BUSY_STATUSES.includes(response.status);
      throw error;
    }
    const result = JSON.parse(await readLimited(response.body));
    const isComplete =
      Array.isArray(result?.elements) &&
      result.elements.length <= PLACES_MAX + 1 &&
      !result.remark; // Overpass writes here what went wrong
    if (!isComplete) {
      throw new Error("Overpass returned an incomplete response.");
    }
    return result;
  }

  function saveAnswer(key, answer) {
    if (savedAnswers.size >= ANSWERS_KEPT_MAX) {
      const oldestKey = savedAnswers.keys().next().value;
      savedAnswers.delete(oldestKey);
    }
    savedAnswers.set(key, { expiresAt: clock() + ANSWER_KEPT_MS, answer });
  }

  return { search };
}

// A very large answer would fill the memory, so reading stops at the limit.
async function readLimited(body) {
  const chunks = [];
  let size = 0;
  for await (const chunk of body) {
    size += chunk.byteLength;
    if (size > ANSWER_MAX_BYTES) {
      throw new Error("Overpass response too large.");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

// --- Read the answer -----------------------------------------------------------

// When was this map last updated? Returns null when Overpass does not say.
function readMapTime(result) {
  const text = result.osm3s?.timestamp_osm_base;
  const isTime = typeof text === "string" && Number.isFinite(Date.parse(text));
  return isTime ? new Date(text).toISOString() : null;
}

// Returns null for anything that is not a pharmacy in this area. Everyone can
// change OpenStreetMap, so nothing in it is trusted.
function readPharmacy(place, center) {
  // A large building is a "way" or a "relation", and has its middle in `center`.
  const latitude = place?.type === "node" ? place.lat : place?.center?.lat;
  const longitude = place?.type === "node" ? place.lon : place?.center?.lon;
  const isPharmacy =
    PLACE_TYPES.includes(place?.type) &&
    Number.isSafeInteger(place.id) &&
    place.id > 0 &&
    place.tags?.amenity === "pharmacy" &&
    isLatitude(latitude) &&
    isLongitude(longitude);
  if (!isPharmacy) return null;

  const distanceMeters = getDistance(center, { latitude, longitude });
  if (distanceMeters > center.radiusMeters) return null;

  const read = (name) => readTag(place.tags[name]);
  const street = joinTexts(
    [read("addr:housenumber"), read("addr:street")],
    " ",
  );
  const key = `${place.type}/${place.id}`;
  return {
    externalPlaceKey: key,
    name: read("name") || read("brand") || "Unnamed pharmacy listing",
    latitude,
    longitude,
    distanceMeters,
    phone: read("contact:phone") || read("phone"),
    address: joinTexts([street, read("addr:place"), read("addr:city")], ", "),
    openingHours: read("opening_hours"),
    listingUrl: `https://www.openstreetmap.org/${key}`,
  };
}

const readTag = (value) =>
  typeof value === "string" ? value.trim().slice(0, 200) : "";

const joinTexts = (texts, separator) => texts.filter(Boolean).join(separator);

// The distance in metres over the round earth (the "haversine" formula).
function getDistance(from, to) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const earthDiameter = 12742000;
  const latitudeStep = toRadians(to.latitude - from.latitude);
  const longitudeStep = toRadians(to.longitude - from.longitude);
  const part =
    Math.sin(latitudeStep / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      Math.sin(longitudeStep / 2) ** 2;
  return Math.round(earthDiameter * Math.asin(Math.sqrt(Math.min(1, part))));
}
