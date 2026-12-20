import React from 'react';
import { TouchableOpacity, type StyleProp, type ViewStyle, type TextStyle } from 'react-native';
import { T, useAppColors } from './LanguageContext';
import { BTN_SM, BTN_RADIUS } from './buttonStyles';

/**
 * Every button in a screen's or a window's top bar — back, close, accessibility,
 * cancel — one size and one shape (Ofek, 30.11.2026: "כל הכפתורים באותו הגודל
 * ובאותה הצורה"). They were circles of 36, 42, 48 and 52 points beside rounded
 * squares of 32 and 44, each screen with its own. The home header's buttons
 * (home.tsx s.hdrBtn) share the height and the corners.
 */
export const HEADER_BTN: ViewStyle = { ...BTN_SM, height: BTN_SM.minHeight, minWidth: 72, paddingHorizontal: 14, paddingVertical: 0 };
export const HEADER_BTN_TEXT: TextStyle = { fontSize: 14, fontWeight: '800', textAlign: 'center' };
/**
 * The send button beside a chat's text field, one size and one shape in every
 * chat (they were 38, 40, 42 and 44 points, half of them circles). It carries an
 * icon (lib/ChatIcon). The field takes CHAT_FIELD_RADIUS and holds the photo and
 * record buttons inside it (lib/ChatField, 9.12.2026).
 */
export const CHAT_BTN: ViewStyle = { ...BTN_SM, height: BTN_SM.minHeight, minWidth: 56, paddingVertical: 0 };
export const CHAT_FIELD_RADIUS = BTN_RADIUS;
/** On a dark (blue) top bar, and on a light one. */
export const HEADER_BTN_ON_DARK = 'rgba(255,255,255,0.18)';
export const HEADER_BTN_ON_LIGHT = '#EEF4FB';

export default function HeaderButton({
  label, onPress, onDark = true, tint, textColor, accessibilityLabel, style, disabled,
}: {
  label: string;
  onPress: () => void;
  /** On the blue top bar (default) or a light one. */
  onDark?: boolean;
  /** A background of its own — a red "delete" in a selection bar. */
  tint?: string;
  textColor?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  const C = useAppColors();
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={[HEADER_BTN, { backgroundColor: tint ?? (onDark ? HEADER_BTN_ON_DARK : HEADER_BTN_ON_LIGHT), opacity: disabled ? 0.6 : 1 }, style]}
    >
      <T
        style={[HEADER_BTN_TEXT, { color: textColor ?? (onDark || tint ? '#FFFFFF' : C.blueDark) }]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
      >
        {label}
      </T>
    </TouchableOpacity>
  );
}
