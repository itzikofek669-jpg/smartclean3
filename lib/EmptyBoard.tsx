import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { BTN_SM, BTN_SM_TEXT } from './buttonStyles';
import type { emptyBoardReason } from './jobSearch';
import { T, useAppColors, useLanguage } from './LanguageContext';

/**
 * The board with nothing on it: why, and what can be done about it (24.12.2026).
 * As the website's (components/EmptyBoard there).
 */
export function EmptyBoard({ why, far, km, onClear, onRange }: ReturnType<typeof emptyBoardReason> & { km: number; onClear: () => void; onRange: () => void }) {
  const { t: tBase } = useLanguage();
  const t = tBase as any;
  const C = useAppColors();
  const line = why === 'none' ? (t.noJobsTitle ?? 'אין עבודות זמינות כרגע')
    : why === 'search' ? t.boardNoMatch
    : String(t.boardFar).replace('{km}', String(km)).replace('{n}', String(far));
  return (
    <View style={{ alignItems: 'center', marginTop: 50, paddingHorizontal: 24 }}>
      <T style={{ textAlign: 'center', color: C.textSub, fontSize: 14, marginTop: 40, marginBottom: why === 'none' ? 6 : 12 }}>{line}</T>
      {why === 'none' ? (
        <T style={{ fontSize: 13, color: C.textSub, textAlign: 'center' }}>{t.noJobsSub ?? 'ברגע שלקוח יפרסם ניקיון — הוא יופיע כאן'}</T>
      ) : (
        <TouchableOpacity accessibilityRole="button" onPress={why === 'search' ? onClear : onRange} style={{ ...BTN_SM, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.blue }}>
          <T style={{ ...BTN_SM_TEXT, color: C.blue, textAlign: 'center' }}>{why === 'search' ? t.boardClearSearch : t.boardFarBtn}</T>
        </TouchableOpacity>
      )}
    </View>
  );
}
