import React from 'react';
import { Alert, Linking, StyleSheet, TouchableOpacity, View } from 'react-native';
import { T } from './LanguageContext';
import { BTN } from './buttonStyles';
import { isBitLink } from './photos';
import { trNow } from './trNow';

/**
 * Bit's own address, bare. The links used to carry ?amount=…&phone=…, which Bit
 * never took: every one of them opened the bank's "page not available"
 * (checked 20.12.2026). The card says the amount.
 */
export const BIT_URL = 'https://www.bitpay.co.il/';

/**
 * The line a booking paid with Bit leaves in the chat. It carries an amount and
 * no `text`, so every chat but the provider card's own drew it as an empty
 * bubble — the client could not pay from "Messages", the provider saw a blank
 * line under the booking (found 20.12.2026). Only the payer gets the button,
 * and only for a real Bit link (lib/photos isBitLink).
 */
export function BitCard({ m, mine }: { m: { amount?: unknown; bitLink?: unknown }; mine: boolean }) {
  'use no memo';
  const pay = mine && isBitLink(m.bitLink);
  return (
    <View style={s.card}>
      <T style={s.title}>{trNow(pay ? 'paymentRequestTitle' : 'payBit')}</T>
      <T style={[s.amount, !pay && { marginBottom: 0 }]}>₪{Number(m.amount) || 0}</T>
      {pay && (
        <TouchableOpacity style={s.btn} accessibilityRole="button"
          onPress={() => Linking.openURL(BIT_URL).catch(() => Alert.alert(trNow('payBit'), trNow('payWithBit')))}>
          <T style={s.btnText}>{trNow('payWithBit')}</T>
        </TouchableOpacity>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card:    { backgroundColor: '#EEF6FF', borderRadius: 14, padding: 14, marginVertical: 4, borderWidth: 1.5, borderColor: '#3B82F6', minWidth: 160, alignItems: 'center' },
  title:   { fontSize: 13, fontWeight: '700', color: '#1D4ED8', marginBottom: 4, textAlign: 'center' },
  amount:  { fontSize: 24, fontWeight: '900', color: '#1D4ED8', marginBottom: 10, textAlign: 'center' },
  btn:     { ...BTN, backgroundColor: '#2563EB', paddingHorizontal: 20 },
  btnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF', textAlign: 'center' },
});
