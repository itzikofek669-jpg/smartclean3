import React, { useState } from 'react';
import { Linking, TouchableOpacity, View } from 'react-native';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { loadProviderPhone } from './contact';
import { logError } from './logError';

/** A number to press and call, as it stands on every booking card. */
function PhoneLine({ phone }: { phone: string }) {
  const { isRTL } = useLanguage();
  const C = useAppColors();
  return (
    <TouchableOpacity hitSlop={8} onPress={() => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(() => {})} accessibilityRole="link">
      <T style={{ fontSize: 13, color: C.blue, textDecorationLine: 'underline', textAlign: 'right' }}>{isRTL ? '' : '\u200E'}{phone}</T>
    </TouchableOpacity>
  );
}

/**
 * The provider's phone on the client's own booking (24.12.2026): it is on no
 * profile any more. A link; pressed, it asks the server, and the number stands
 * in its place. Kept here only, so the card opened again asks again. Drawn where
 * lib/jobBanner phoneOffered says so. As on the website (components/ContactLines).
 */
export function ProviderPhone({ bookingId }: { bookingId: string }) {
  const { t: tBase } = useLanguage();
  const t = tBase as any;
  const C = useAppColors();
  const [phone, setPhone] = useState<string | null>(null);
  const [state, setState] = useState<'' | 'wait' | 'failed'>('');
  const show = async () => {
    if (state === 'wait') return;
    setState('wait');
    try {
      setPhone(await loadProviderPhone(bookingId));
      setState('');
    } catch (err) {
      logError('providerPhone', err);
      setState('failed');
    }
  };
  if (phone) return <PhoneLine phone={phone} />;
  if (phone === '') return <T style={{ fontSize: 13, color: C.textSub, textAlign: 'right' }}>{t.phoneNone}</T>;
  return (
    <View style={{ gap: 2 }}>
      <TouchableOpacity hitSlop={6} accessibilityRole="button" disabled={state === 'wait'} onPress={show} style={{ paddingVertical: 4 }}>
        <T style={{ fontSize: 13, fontWeight: '800', color: C.blue, textDecorationLine: 'underline', textAlign: 'right' }}>{state === 'wait' ? '…' : t.phoneShow}</T>
      </TouchableOpacity>
      {state === 'failed' && <T accessibilityLiveRegion="polite" style={{ fontSize: 12, color: '#B91C1C', textAlign: 'right' }}>{t.phoneShowFailed}</T>}
    </View>
  );
}

/**
 * What the provider reads in place of the client's address and phone once the
 * server has closed them, three days after the cleaning: `closedAt` on the
 * booking's private half. The phone stays while something is to be paid; `phone`
 * draws it here, on the history's card, which has no other line for it.
 */
export function ClosedContacts({ b, phone = false }: { b: { closedAt?: string; phone?: string }; phone?: boolean }) {
  const { t: tBase } = useLanguage();
  const t = tBase as any;
  const C = useAppColors();
  if (!b.closedAt) return null;
  return (
    <>
      {phone && !!b.phone && <PhoneLine phone={String(b.phone)} />}
      <T style={{ fontSize: 12, lineHeight: 17, color: C.textSub, textAlign: 'right' }}>{b.phone ? t.addressClosedPhoneKept : t.contactsClosed}</T>
    </>
  );
}
