import { useEffect, useMemo, useState } from 'react';
import { getJobCoords } from './jobUtils';
import { findTownPoint, townsToFind } from './townPoints';

/** The app names itself to the map services: both refuse the name Android's client gives (lib/townLookup). */
export const MAP_HEADERS = { 'User-Agent': 'A&M CleanApp/1.0' };

/**
 * A job in a town the table does not list had no distance, and was on everybody's
 * board (24.12.2026): its town is asked for once (lib/townPoints). Until it is
 * found, or when it is not, the job is shown as before. The count goes up with
 * each one found: what is measured by lib/townPoints jobPoint is made anew then,
 * on the board and in the urgent requests of the bookings page (lib/urgentForHer).
 */
export function useTownsFound(jobs: readonly any[]): number {
  const [found, setFound] = useState(0);
  const towns = useMemo(() => townsToFind(jobs, getJobCoords), [jobs]);
  useEffect(() => {
    let on = true;
    for (const town of towns ? towns.split('\n') : []) {
      void findTownPoint(town, MAP_HEADERS).then(at => { if (at && on) setFound(n => n + 1); });
    }
    return () => { on = false; };
  }, [towns]);
  return found;
}
