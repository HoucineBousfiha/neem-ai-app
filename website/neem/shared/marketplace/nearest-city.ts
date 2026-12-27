// Copied from src/shared/marketplace/nearest-city.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// The Neem city nearest to a position, worked out on the phone or in the browser: the position itself
// is never sent. For the website, whose browser gives no place name, and for the app when the phone's
// own name for the place matches no city. Pure, so it is tested without either.

/** Each city's centre: latitude, longitude. */
const CENTRES: Record<string, readonly [number, number]> = {
  agadir: [30.42, -9.6],
  "al-hoceima": [35.25, -3.93],
  "beni-mellal": [32.34, -6.36],
  berrechid: [33.27, -7.59],
  casablanca: [33.57, -7.59],
  dakhla: [23.68, -15.96],
  "el-jadida": [33.25, -8.5],
  errachidia: [31.93, -4.42],
  essaouira: [31.51, -9.77],
  fes: [34.03, -5.0],
  guelmim: [28.99, -10.06],
  kenitra: [34.26, -6.58],
  khemisset: [33.82, -6.07],
  khouribga: [32.88, -6.91],
  "ksar-el-kebir": [35.0, -5.9],
  laayoune: [27.15, -13.2],
  larache: [35.19, -6.16],
  marrakech: [31.63, -8.0],
  meknes: [33.89, -5.55],
  mohammedia: [33.69, -7.38],
  nador: [35.17, -2.93],
  ouarzazate: [30.92, -6.89],
  oujda: [34.68, -1.91],
  rabat: [34.02, -6.84],
  safi: [32.3, -9.24],
  sale: [34.05, -6.8],
  settat: [33.0, -7.62],
  tangier: [35.77, -5.8],
  taza: [34.21, -4.01],
  temara: [33.92, -6.91],
  tetouan: [35.57, -5.37],
};

/** Further than this from every city, the buyer says where they are. */
const MAX_KM = 60;
/** North of Tangier's cape is Spain, a few kilometres over the water. */
const NORTH = 35.93;

const EARTH_KM = 6371;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

function distanceKm([lat1, lng1]: readonly [number, number], [lat2, lng2]: readonly [number, number]) {
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
}

/** The nearest of these cities to a position, or null when none is near. */
export function nearestCity({ latitude, longitude }: { latitude: number; longitude: number }, cities: readonly { id: string }[]): string | null {
  if (latitude > NORTH) return null;
  let nearest: { id: string; km: number } | null = null;
  for (const { id } of cities) {
    const centre = CENTRES[id];
    if (!centre) continue;
    const km = distanceKm([latitude, longitude], centre);
    if (km <= MAX_KM && (!nearest || km < nearest.km)) nearest = { id, km };
  }
  return nearest?.id ?? null;
}

/** The cities it knows, for the test that every seeded city is among them. */
export const LOCATED_CITIES = Object.keys(CENTRES);
