import React, { useMemo } from 'react';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { getDistanceKm, getJobCoords, isRegionGuess } from './jobUtils';
import { usualPriceFor, usualPriceLine } from './usualPrice';

/**
 * What is usual to pay for an hour, under the amounts of the urgent form and of the
 * one for another date (30.12.2026): from the providers on his list who do the kinds
 * chosen, near the address when its town is known. Nothing when fewer than three say
 * a price. Only said — the amount he chose stays (lib/usualPrice). As the website's
 * components/UsualPriceLine.
 */
export default function UsualPriceLine({ providers, services, address }: { providers: readonly any[]; services: readonly string[]; address: string }) {
  const { t } = useLanguage();
  const C = useAppColors();
  const kinds = services.join(' + ');
  const at = getJobCoords({ address });
  const lat = at?.lat, lng = at?.lng;
  const said = useMemo(() => usualPriceFor(
    providers,
    kinds.split(' + ').filter(Boolean),
    // One placed by the middle of her region is a guess: no distance can be said of her.
    lat === undefined || lng === undefined ? null
      : (c: any) => (!isRegionGuess(c) && typeof c.lat === 'number' && typeof c.lng === 'number' ? getDistanceKm(lat, lng, c.lat, c.lng) : null),
  ), [providers, kinds, lat, lng]);
  return said && <T style={{ fontSize: 12.5, lineHeight: 18, color: C.textSub, textAlign: 'center' }}>{usualPriceLine(t, said)}</T>;
}
