import { deleteField } from 'firebase/firestore';
import { CITY_COORDS } from './jobUtils';
import { FAR_FROM_TOWN_KM, kmFromTown, placeOnSave, type Place, type PlaceOnSave } from './townLookup';
import { sameTown } from './townName';

const listedAt = (town: string): Place | null => (Object.prototype.hasOwnProperty.call(CITY_COORDS, town) ? CITY_COORDS[town] : null);

/**
 * The phone's own map, asked for an address the two services did not find — and
 * only for an answer in the town she wrote (24.12.2026). It gives the first hit
 * for the text: "הרצל 5, מושב כרמיה" was answered with a Herzl 5 in Ness Ziona,
 * and she was saved there. In a listed town by the distance from it; in another
 * by the name the phone itself gives to that point. Null: not known to be there.
 *
 * Throws where the phone does not let the app ask (Android, with no permission).
 */
export async function phonePlace(address: string, town: string): Promise<Place | null> {
  const Location = await import('expo-location');
  const hit = (await Location.geocodeAsync(address))[0];
  if (!hit || !town) return null;
  const at = { lat: hit.latitude, lng: hit.longitude };
  const listed = listedAt(town);
  if (listed) return (kmFromTown(at, listed) ?? Infinity) <= FAR_FROM_TOWN_KM ? at : null;
  const there = (await Location.reverseGeocodeAsync({ latitude: at.lat, longitude: at.lng }).catch(() => []))[0];
  const names = [there?.city, there?.district, there?.subregion, there?.name].filter((x): x is string => !!x);
  return names.some(n => sameTown(bare(n), bare(town))) ? at : null;
}
/** "מושב כרמיה" and "כרמיה" are one place. */
const bare = (name: string) => name.replace(/^(קיבוץ|קבוץ|מושבה|מושב|יישוב|ישוב)\s+/, '').trim();

/**
 * What a provider's profile does with her place (lib/townLookup placeOnSave), as
 * fields to write: when she saves it, and when it is opened while the place saved
 * was never checked (`placeUnsure`). `say`: what to tell her.
 */
export async function providerPlace(p: {
  moved: boolean; address: string; town: string; townBefore?: string;
  stored: { lat?: unknown; lng?: unknown }; unsure?: unknown;
}): Promise<{ fields: Record<string, any>; say: PlaceOnSave['say'] }> {
  const r = await placeOnSave({
    ...p, listed: listedAt(p.town),
    headers: { 'User-Agent': 'A&M CleanApp/1.0' },
    also: () => phonePlace(p.address, p.town),
  });
  const fields: Record<string, any> = {};
  if (r.place === 'clear') { fields.lat = deleteField(); fields.lng = deleteField(); }
  else if (r.place !== 'keep') { fields.lat = r.place.lat; fields.lng = r.place.lng; }
  if (r.unsure ? r.unsure !== p.unsure : !!p.unsure) fields.placeUnsure = r.unsure ?? deleteField();
  return { fields, say: r.say };
}

/** The text for it, '' for none (lib/translations). */
export const PLACE_SAY: Record<PlaceOnSave['say'], string> = { '': '', town: 'placeOnlyTown', none: 'placeNotFound', unchecked: 'placeNotChecked' };
