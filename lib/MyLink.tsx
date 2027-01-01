import React from 'react';
import { Share, StyleSheet, TouchableOpacity, View } from 'react-native';
import { AppColors, T, useAppColors, useLanguage } from './LanguageContext';
import { BTN_SM, BTN_SM_TEXT } from './buttonStyles';
import { logError } from './logError';
import { notify } from './notify';
import { personalLinkMessage } from './personalLink';
import { shownPrice } from './providerPrice';

/**
 * A provider's personal link, on their own profile (Ofek, 1.1.2027; lib/personalLink): a row as
 * the one of the reviews above it, and "send" opens the phone's own share sheet with the message
 * and the link. Closing that sheet is an answer, and nothing is said.
 *
 * No link for a profile that clients do not see or cannot order from (the server's rule,
 * worker/notify.js publicProvider): the row says what is missing, in the words that the board
 * and the form have for it, and opens the form. The website's twin is components/MyLink.
 */
export function MyLink({ uid, profile, onEdit }: { uid: string; profile: Record<string, any>; onEdit: () => void }) {
  const { t: tBase } = useLanguage();
  const t = tBase as any;
  const C = useAppColors();
  const s = createS(C);
  const kinds = Array.isArray(profile.types) ? profile.types : Array.isArray(profile.services) ? profile.services : [];
  const missing = !String(profile.name ?? '').trim() ? t.vErrNameRequired
    : !kinds.length ? t.regErrTypes
      : shownPrice(profile) === null ? t.priceNeededSub : '';

  const send = () => {
    // Whoever opens it with no account reads a list that the server makes twice an hour: she is
    // put on it now (worker/notify.js my_link). Not waited for, and an older server knows no such thing.
    void notify({ event: 'my_link' });
    Share.share({ message: personalLinkMessage(t.myLinkMsg, uid) }).catch((err) => logError('myLink:share', err));
  };

  const ident = (
    <View style={{ flex: 1 }}>
      <T style={s.title}>{t.myLinkTitle}</T>
      <T style={s.sub}>{missing || t.myLinkSub}</T>
    </View>
  );
  if (missing) return <TouchableOpacity style={[s.box, s.head]} activeOpacity={0.8} onPress={onEdit} accessibilityRole="button">{ident}</TouchableOpacity>;
  return (
    <View style={[s.box, s.head]}>
      {ident}
      <TouchableOpacity style={s.send} onPress={send} accessibilityRole="button">
        <T style={s.sendText}>{t.myLinkSend}</T>
      </TouchableOpacity>
    </View>
  );
}

const createS = (c: AppColors) => StyleSheet.create({
  // As lib/MyReviews.
  box:      { backgroundColor: c.blueLight, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, marginHorizontal: 16, marginTop: 12 },
  head:     { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  title:    { fontSize: 15, fontWeight: '800', color: c.textDark, textAlign: 'right' },
  sub:      { fontSize: 12, color: c.textSub, marginTop: 2, textAlign: 'right' },
  send:     { ...BTN_SM, minWidth: 84, backgroundColor: c.blue },
  sendText: { ...BTN_SM_TEXT, color: c.white, textAlign: 'center' },
});
