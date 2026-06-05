// Broad-region centroids for the bubble map, as [longitude, latitude].
// Keys are normalized (lowercased, non-alphanumerics stripped) so "North America",
// "north-america" and "NA" all resolve to the same point. MIRRORED in the aziron-canvas
// starter at src/lib/regionCentroids.js.
const CENTROIDS = {
  // North America
  na: [-100, 45],
  northamerica: [-100, 45],
  unitedstates: [-98, 39],
  unitedstatesofamerica: [-98, 39],
  usa: [-98, 39],
  us: [-98, 39],
  canada: [-106, 56],
  mexico: [-102, 23],
  // Latin / South America
  latam: [-60, -15],
  latinamerica: [-60, -15],
  southamerica: [-60, -15],
  sa: [-60, -15],
  brazil: [-51, -10],
  argentina: [-64, -38],
  chile: [-71, -35],
  // Europe / EMEA
  europe: [10, 54],
  eu: [10, 54],
  emea: [15, 48],
  westerneurope: [4, 50],
  easterneurope: [25, 50],
  uk: [-2, 54],
  unitedkingdom: [-2, 54],
  germany: [10, 51],
  france: [2, 47],
  spain: [-4, 40],
  italy: [12, 42],
  // Middle East & Africa
  mea: [45, 25],
  middleeast: [45, 25],
  uae: [54, 24],
  saudiarabia: [45, 24],
  africa: [20, 2],
  northafrica: [18, 28],
  subsaharanafrica: [22, -5],
  southafrica: [24, -29],
  nigeria: [8, 9],
  // Asia / APAC
  apac: [108, 22],
  asia: [100, 34],
  asiapacific: [115, 15],
  southasia: [78, 22],
  southeastasia: [108, 8],
  eastasia: [115, 35],
  india: [79, 22],
  china: [104, 35],
  japan: [138, 37],
  singapore: [104, 1],
  indonesia: [118, -2],
  // Oceania
  anz: [145, -30],
  oceania: [145, -25],
  australia: [134, -25],
  newzealand: [172, -42],
};

const normalize = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

// Returns [lon, lat] for a region label, or null if unknown (caller skips the marker).
export function centroidFor(region) {
  const key = normalize(region);
  return (key && CENTROIDS[key]) || null;
}
