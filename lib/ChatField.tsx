import React from 'react';
import { View, TouchableOpacity, type TextInputProps, type StyleProp, type ViewStyle, type TextStyle } from 'react-native';
import TextInput from './DirTextInput';
import { ChatIcon } from './ChatIcon';
import { CHAT_BTN } from './HeaderButton';
import { trNow } from './trNow';
import { useScreenReader } from './useScreenReader';

/**
 * A chat's writing line with the photo and record buttons inside it, at the end
 * beside the send button (Ofek, 9.12.2026: "בתוך השורת כתיבה", and "באותו
 * הגודל" — the two are one size). Send stays outside, as before. Every chat
 * uses this, for clients and providers alike.
 */
type Props = TextInputProps & {
  /** The line's own look: background, border and corners. */
  fieldStyle: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  onPhoto?: () => void;
  /** Press and hold to record; let go to send. With a screen reader on: one press, and another to send. */
  onRecordStart?: () => void;
  onRecordEnd?: () => void;
  recording?: boolean;
  /** The buttons sit beside send: at the line's start when send comes before it, at its end when after. */
  iconsAfter?: boolean;
};

/** The two buttons inside the line, one size. */
const ICON_BTN = 34;
const ICON = 20;

export function ChatField({ fieldStyle, inputStyle, onPhoto, onRecordStart, onRecordEnd, recording, iconsAfter, ...input }: Props) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const reader = useScreenReader();
  const photo = onPhoto ? (
    <TouchableOpacity key="photo" accessibilityRole="button" accessibilityLabel={trNow('a11yAttachPhoto')}
      hitSlop={6}
      style={[BTN, { backgroundColor: '#DBEAFE' }]}
      onPress={onPhoto}
    >
      <ChatIcon name="photo" color="#1E40AF" size={ICON} />
    </TouchableOpacity>
  ) : null;
  const record = onRecordStart && onRecordEnd ? (
    <TouchableOpacity key="record" accessibilityRole="button" accessibilityLabel={recording ? `${trNow('recordingAudio')} ${trNow('sendBtn')}` : trNow('a11yRecordVoice')}
      accessibilityHint={reader && !recording ? trNow('pressToRecord') : undefined}
      hitSlop={6}
      style={[BTN, { backgroundColor: recording ? '#EF4444' : '#25D366' }]}
      {...(reader ? { onPress: recording ? onRecordEnd : onRecordStart } : { onPressIn: onRecordStart, onPressOut: onRecordEnd })}
      activeOpacity={0.8}
    >
      <ChatIcon name="record" color="#fff" size={ICON} />
    </TouchableOpacity>
  ) : null;
  // Its name is the hint in it: with a word typed, a screen reader had none to say (24.12.2026).
  const field = <TextInput key="input" accessibilityLabel={input.placeholder} {...input} style={[INPUT, inputStyle]} />;
  return (
    <View style={[FIELD, fieldStyle]}>
      {iconsAfter ? [field, photo, record] : [record, photo, field]}
    </View>
  );
}

const FIELD: ViewStyle = {
  flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4,
  minHeight: CHAT_BTN.height as number, paddingHorizontal: 4,
};
const INPUT: TextStyle = { flex: 1, paddingHorizontal: 8, paddingVertical: 8, fontSize: 14 };
const BTN: ViewStyle = { width: ICON_BTN, height: ICON_BTN, borderRadius: ICON_BTN / 2, alignItems: 'center', justifyContent: 'center' };
