/**
 * The bottom sheet of the payment and of the rating (23.12.2026): white, a
 * handle, over the dimmed screen — the website's `.sheet`. The two are the same
 * wherever they open, so what is around their content is written once.
 */
import React from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppColors, useLanguage } from './LanguageContext';
import { sheetBox, sheetHost } from './wide';

export function SettleSheet({ visible = true, onShow, onBack, onBackdrop, children }: {
  visible?: boolean;
  /** It is on screen: home's window queue waits for that. */
  onShow?: () => void;
  /** Android's back button. */
  onBack: () => void;
  /** A press outside. Left out while something typed would be lost. */
  onBackdrop?: () => void;
  children: React.ReactNode;
}) {
  const C = useAppColors();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="slide" onShow={onShow} onRequestClose={onBack}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <KeyboardAvoidingView style={{ flex: 1, ...sheetHost(winW) }} behavior="padding">
          {/* Beside the sheet, not around it: a ScrollView inside a touchable does not scroll on Android. */}
          <Pressable style={StyleSheet.absoluteFill} onPress={onBackdrop} accessible={false} />
          <View accessibilityViewIsModal onAccessibilityEscape={onBack} style={[{ backgroundColor: C.white, borderTopStartRadius: 24, borderTopEndRadius: 24, maxHeight: winH * 0.9, flexShrink: 1 }, sheetBox(winW)]}>
            {/* The handle is also the way out for a screen reader: the dimmed screen is
                out of its reach here, and an iPhone has no back button (24.12.2026). */}
            <Pressable accessible={!!onBackdrop} accessibilityRole="button" accessibilityLabel={t.closeBtn} onPress={onBackdrop}
              style={{ alignSelf: 'center', paddingHorizontal: 24, paddingTop: 20, paddingBottom: 12 }}>
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: C.blueBorder }} />
            </Pressable>
            <ScrollView
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 12) + 12 }}
              keyboardShouldPersistTaps="handled"
              bounces={false}
            >
              {children}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
