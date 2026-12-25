/**
 * "Book her again?" after a good rating (lib/retention shouldOfferRebook): the
 * one window for it, on the home screen and over the client's bookings. The
 * website's is RebookOffer in components/RateWindow.tsx.
 */
import React from 'react';
import { Modal, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { BTN } from './buttonStyles';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { smallCard } from './wide';

export function RebookOffer({ b, visible, onShow, onYes, onClose }: {
  b: any; onYes: () => void; onClose: () => void;
  /** The home screen shows it only in its turn (useWindowQueue); elsewhere it is up while mounted. */
  visible?: boolean; onShow?: () => void;
}) {
  const { t } = useLanguage();
  const C = useAppColors();
  const { width: winW } = useWindowDimensions();
  return (
    <Modal visible={visible ?? true} onShow={onShow} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24 }}>
        <View style={[{ backgroundColor: C.white, borderRadius: 24, padding: 24, alignItems: 'center', gap: 12 }, smallCard(winW)]}>
          <T style={{ fontSize: 20, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>
            {String((t as any).rebookOfferTitle ?? 'להזמין שוב את {name}?')
              .replace('{name}', () => b?.cleanerName || t.cleanerLabel || 'נותן השירות')}
          </T>
          <T style={{ fontSize: 14, color: C.textSub, textAlign: 'center', lineHeight: 22 }}>
            {(t as any).rebookOfferSub ?? 'אותה כתובת, אותו שירות ואותו מספר שעות — רק לבחור מועד. בטופס אפשר גם לקבוע ניקיון קבוע, כל שבוע או כל חודש.'}
          </T>
          <TouchableOpacity accessibilityRole="button" style={{ ...BTN, backgroundColor: C.blue, width: '100%', marginTop: 4 }} onPress={onYes}>
            <T style={{ fontSize: 16, fontWeight: '900', color: '#fff', textAlign: 'center' }}>{(t as any).rebookOfferYes ?? 'כן, להזמין שוב'}</T>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={{ paddingVertical: 10, width: '100%', alignItems: 'center' }} onPress={onClose}>
            <T style={{ fontSize: 14, color: C.textSub, fontWeight: '700', textAlign: 'center' }}>{(t as any).rebookOfferLater ?? 'לא עכשיו'}</T>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
