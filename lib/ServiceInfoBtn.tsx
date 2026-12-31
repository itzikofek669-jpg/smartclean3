import { trNow } from './trNow';
import React, { useEffect, useState } from 'react';
import {
  View, TouchableOpacity, Modal, StyleSheet, ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { SERVICE_ICONS, SERVICE_DESCRIPTIONS } from './serviceDescriptions';
import { serviceLinesFor } from './serviceLines';
import { BTN } from './buttonStyles';

interface Props {
  serviceKey: string;
  // מצב פיל — הכפתור עצמו הוא הפיל
  inlinePill?: boolean;
  label?: string;
  pillStyle?: any;
  pillTextStyle?: any;
  hideInfo?: boolean; // הסתר סימן ℹ, אבל הפיל עדיין לחיץ
  // כשמוגדר — לחיצה מפעילה את זה במקום לפתוח את פירוט השירות
  // (כרטיס מכווץ: לחיצה ראשונה מרחיבה, ורק במורחב לחיצה פותחת פירוט)
  onPressOverride?: () => void;
  // Told while its window is up. The screen holds its own other windows meanwhile
  // (app/home otherSheetUp, 31.12.2026): an iPhone refuses a second one.
  onOpenChange?: (open: boolean) => void;
}

// The service's name in the reader's language. The key itself is Hebrew, and
// the window's title showed it as is: "ניקיון רגיל" over Russian lines.
const EMOJI = /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu;
function serviceName(t: any, key: string): string {
  const types = t?.types;
  const v = types && Object.prototype.hasOwnProperty.call(types, key) ? types[key] : key;
  return String(v ?? key).replace(EMOJI, '').replace(/\s+/g, ' ').trim() || key;
}

export default function ServiceInfoBtn({ serviceKey, inlinePill, label, pillStyle, pillTextStyle, hideInfo, onPressOverride, onOpenChange }: Props) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const C = useAppColors();
  const { isRTL, lang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const desc = SERVICE_DESCRIPTIONS[serviceKey] ? serviceLinesFor(serviceKey, lang) : undefined;
  const icon = SERVICE_ICONS[serviceKey] || '';
  // A service with no lines has no window; and one whose button leaves the screen goes with it.
  const up = open && !!desc;
  useEffect(() => {
    if (!up) return;
    onOpenChange?.(true);
    return () => onOpenChange?.(false);
  }, [up, onOpenChange]);

  // ─── מצב פיל מובנה ───────────────────────────────────────────────────────
  if (inlinePill) {
    return (
      <>
        <TouchableOpacity
          onPress={() => (onPressOverride ? onPressOverride() : setOpen(true))}
          style={[pillStyle, { flexDirection: 'row-reverse', alignItems: 'center', gap: 4 }]}
          accessibilityRole="button"
          accessibilityLabel={trNow('a11yServiceDetails', { label: label ?? '' })}
        >
          <T style={pillTextStyle} numberOfLines={1}>{label}</T>
        </TouchableOpacity>

        {desc && (
          <InfoModal
            open={open}
            onClose={() => setOpen(false)}
            icon={icon}
            serviceKey={serviceKey}
            desc={desc}
          />
        )}
      </>
    );
  }

  // ─── מצב כפתור ℹ בלבד ───────────────────────────────────────────────────
  if (!desc) return null;
  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={styles.btn}
        accessibilityRole="button"
        accessibilityLabel={trNow('a11yServiceAbout', { name: serviceName(t, serviceKey) })}
      >
        <T style={[styles.icon, { color: C.blue }]}>{trNow('wordDetails')}</T>
      </TouchableOpacity>

      <InfoModal
        open={open}
        onClose={() => setOpen(false)}
        icon={icon}
        serviceKey={serviceKey}
        desc={desc}
      />
    </>
  );
}

// ─── Modal משותף ─────────────────────────────────────────────────────────────
function InfoModal({ open, onClose, icon, serviceKey, desc }: {
  open: boolean; onClose: () => void;
  icon: string; serviceKey: string; desc: string[];
}) {
  const C = useAppColors();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      {/* Backdrop beside the card, not around it: a ScrollView inside a touchable
          does not scroll on Android, so a list past the old fixed 280 was cut off. */}
      <View style={[styles.backdrop, { paddingTop: Math.max(insets.top, 24) + 12, paddingBottom: Math.max(insets.bottom, 24) + 12 }]}>
        <TouchableOpacity
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]}
          activeOpacity={1}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t.closeBtn}
        />
        <View style={[styles.card, { backgroundColor: C.white, borderColor: C.blueBorder }]}>
          <View style={[styles.cardHeader, { backgroundColor: C.blue }]}>
            <T style={styles.cardTitle}>{serviceName(t, serviceKey)}</T>
          </View>
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ padding: 16, gap: 10 }} persistentScrollbar>
            {desc.map((line, i) => (
              <View key={i} style={styles.line}>
                <T style={[styles.lineText, { color: C.textDark }]}>{line}</T>
              </View>
            ))}
          </ScrollView>
          <TouchableOpacity style={[styles.closeBtn, { backgroundColor: C.blue }]} onPress={onClose}>
            <T style={styles.closeBtnText}>{t.closeBtn}</T>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  btn:          { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  icon:         { fontSize: 12, fontWeight: '800', textDecorationLine: 'underline', textAlign: 'center' },
  backdrop:     { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  card:         { width: 300, maxHeight: '100%', borderRadius: 18, overflow: 'hidden', borderWidth: 1, elevation: 12, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10 },
  cardHeader:   { paddingHorizontal: 16, paddingVertical: 12 },
  cardTitle:    { fontSize: 15, fontWeight: '900', color: '#fff', textAlign: 'center' },
  line:         { flexDirection: 'row', justifyContent: 'center' },
  lineText:     { fontSize: 13, lineHeight: 22, textAlign: 'center' },
  closeBtn:     { ...BTN, margin: 12, marginTop: 4 },
  closeBtnText: { fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' },
});
