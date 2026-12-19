// A4 Nearby pharmacies: limits, and the check of a place. Owner: Sadat.

export const RADIUS_MIN = 100; // metres
export const RADIUS_MAX = 5000;
export const PHARMACIES_SHOWN = 20;

// A search result can be saved for ten minutes. A saved pharmacy can be used for
// a day, because shops close and move. After that the person searches again.
export const SELECTION_KEPT_MS = 10 * 60000;
export const LISTING_KEPT_MS = 24 * 60 * 60000;

export const isLatitude = (value) =>
  Number.isFinite(value) && Math.abs(value) <= 90;

export const isLongitude = (value) =>
  Number.isFinite(value) && Math.abs(value) <= 180;

export const isArea = ({ latitude, longitude, radiusMeters }) =>
  isLatitude(latitude) &&
  isLongitude(longitude) &&
  Number.isInteger(radiusMeters) &&
  radiusMeters >= RADIUS_MIN &&
  radiusMeters <= RADIUS_MAX;
