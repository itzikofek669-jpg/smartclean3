/**
 * What the two payment sheets draw alike: the client's (lib/PaySheet) and the
 * provider's "ask for payment" (lib/AskPaySheet). The website's are the
 * `.settle-…` classes of styles/settle.css.
 */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { BTN, BTN_SM } from './buttonStyles';
import { T, type AppColors } from './LanguageContext';

/** How long a save there waits for its answer: on a bad line it may never come, and the sheet must not stay locked. */
export const SAVE_WAIT_MS = 12000;

export const payLook = (C: AppColors) => ({
  quiet: { fontSize: 14, fontWeight: '700' as const, color: '#475569', textAlign: 'center' as const },
  line: { fontSize: 14, fontWeight: '600' as const, color: '#042C53', lineHeight: 21, textAlign: 'right' as const },
  note: { backgroundColor: '#EEF5FC', borderRadius: 12, padding: 12, marginTop: 12 },
  // One way under the other, the first of them filled.
  wayBtn: (on: boolean) => ({ ...BTN, minHeight: 48, borderWidth: 1.5, marginTop: 8, borderColor: on ? C.blue : C.blueBorder, backgroundColor: on ? C.blue : C.white }),
  wayText: (on: boolean) => ({ fontSize: 16, fontWeight: '800' as const, color: on ? '#fff' : C.blue, textAlign: 'center' as const }),
  mainBtn: { ...BTN, minHeight: 50, backgroundColor: C.greenText },
  mainText: { fontSize: 17, fontWeight: '900' as const, color: '#fff', textAlign: 'center' as const },
});

/**
 * A value to type elsewhere, with its own "copy": numbers stay left to right.
 * `said`: which one it copies, for a screen reader. `done`: it is on the clipboard.
 */
export function CopyRow({ label, value, isNumber = true, said = label, done, copy, copied, onCopy }: {
  label: string; value: string; isNumber?: boolean; said?: string; done: boolean; copy: string; copied: string; onCopy: () => void;
}) {
  return (
    <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10, backgroundColor: '#EEF5FC', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 }}>
      <View style={{ flex: 1 }}>
        {!!label && <T style={{ fontSize: 12.5, fontWeight: '600', color: '#475569', textAlign: 'right' }}>{label}</T>}
        <T selectable style={{ fontSize: 16, fontWeight: '800', color: '#042C53', textAlign: 'right' }}>{isNumber ? `\u2066${value}\u2069` : value}</T>
      </View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${done ? copied : copy} ${said}`} onPress={onCopy} hitSlop={{ top: 4, bottom: 4 }}
        style={{ ...BTN_SM, paddingHorizontal: 14, borderWidth: 1.5, borderColor: done ? '#D1FAE5' : '#B5D4F4', backgroundColor: done ? '#D1FAE5' : '#fff' }}>
        <T style={{ fontSize: 14, fontWeight: '800', color: done ? '#065F46' : '#185FA5', textAlign: 'center' }}>{done ? copied : copy}</T>
      </TouchableOpacity>
    </View>
  );
}

/** The title, the amount, and a press that copies it (`onCopy`; left out where nothing is typed). Nothing to pay: the title alone. */
export function PayHead({ C, title, amount, done, copy, copied, onCopy }: {
  C: AppColors; title: string; amount: string; done: boolean; copy: string; copied: string; onCopy?: () => void;
}) {
  return (
    <>
      <T accessibilityRole="header" style={{ fontSize: 18, fontWeight: '800', color: C.textDark, textAlign: 'center' }}>{title}</T>
      {!!amount && (
        <>
          <T style={{ fontSize: 34, fontWeight: '900', color: C.textDark, textAlign: 'center', marginTop: 4 }}>{`\u2066₪${amount}\u2069`}</T>
          {!!onCopy && (
            <TouchableOpacity accessibilityRole="button" onPress={onCopy} hitSlop={{ top: 8, bottom: 10, left: 16, right: 16 }} style={{ alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 12, marginTop: 2, marginBottom: 6 }}>
              <T accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '700', color: C.blue, textAlign: 'center' }}>{done ? `✓ ${copied}` : copy}</T>
            </TouchableOpacity>
          )}
        </>
      )}
    </>
  );
}
