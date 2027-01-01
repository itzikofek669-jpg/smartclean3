import { cityFromAddress } from './cityFromAddress';
import { CITY_COORDS } from './jobUtils';
import { placeOfJob } from './townPoints';
import { MAP_HEADERS } from './useTownsFound';

type Row = Record<string, any>;

/**
 * The point a job goes on the board with (1.1.2027, lib/townPoints placeOfJob), or
 * null. `b`: its address and its town; `from`: the job or booking it is made of.
 * The website's own: lib/boardPlace.
 */
export function boardPlace(b: { address?: unknown; addrCity?: unknown }, from?: Row | null): Promise<{ lat: number; lng: number } | null> {
  // The town as it is written on the job (lib/boardJob).
  const town = cityFromAddress(String(b.address || ''), CITY_COORDS) || cityFromAddress(String(b.addrCity || ''), CITY_COORDS);
  return placeOfJob(b.address, town, CITY_COORDS[town], from, MAP_HEADERS);
}
