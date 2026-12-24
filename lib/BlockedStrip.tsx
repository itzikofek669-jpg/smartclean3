import React from 'react';
import { TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { T } from './LanguageContext';
import { BTN_SM } from './buttonStyles';
import { trNow } from './trNow';

/** "החשבון חסום", and the way to support: in place of what the account cannot do (lib/useBlocked). As on the website. */
/** `onOpen`: a window it stands in is closed first, so support is not opened under it. */
export function BlockedStrip({ style, onOpen }: { style?: StyleProp<ViewStyle>; onOpen?: () => void }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  return (
    <View style={[{ backgroundColor: '#DC2626', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, marginHorizontal: 10, marginVertical: 8, gap: 4 }, style]}>
      <T style={{ color: '#fff', fontSize: 15, fontWeight: '900' }}>{trNow('blockedTitle')}</T>
      <T style={{ color: '#fff', fontSize: 13, fontWeight: '600', lineHeight: 18 }}>{trNow('blockedAdminSub')}</T>
      <TouchableOpacity accessibilityRole="button" onPress={() => { onOpen?.(); router.push('/support'); }}
        style={{ ...BTN_SM, alignSelf: 'flex-end', backgroundColor: '#fff', paddingHorizontal: 16, marginTop: 4 }}>
        <T style={{ color: '#B91C1C', fontSize: 13, fontWeight: '800', textAlign: 'center' }}>{trNow('blockedSupportBtn')}</T>
      </TouchableOpacity>
    </View>
  );
}
