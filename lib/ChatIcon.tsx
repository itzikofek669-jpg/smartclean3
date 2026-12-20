import React from 'react';
import { View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { isRtlNow } from './trNow';

/**
 * The icons on a chat's send, photo and record buttons and on a voice message's
 * play / pause, the same in every chat, for clients and providers alike (Ofek,
 * 9.12.2026: back to icons after 28.11 turned them into words). Each button
 * keeps its accessibilityLabel, so a screen reader still says what it does.
 */
export type ChatIconName = 'send' | 'photo' | 'record';
const GLYPH = { send: 'send', photo: 'photo-camera', record: 'mic' } as const;

export function ChatIcon({ name, color, size = 22 }: { name: ChatIconName; color: string; size?: number }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  // The paper plane points the way the line reads: to the left in Hebrew and Arabic.
  const flip = name === 'send' && isRtlNow();
  return (
    <MaterialIcons
      name={GLYPH[name]}
      size={size}
      color={color}
      style={flip ? { transform: [{ scaleX: -1 }] } : undefined}
    />
  );
}

/** Play or pause inside a voice message: a white disc with the blue glyph. */
export function ChatPlayIcon({ playing }: { playing: boolean }) {
  return (
    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
      <MaterialIcons name={playing ? 'pause' : 'play-arrow'} size={20} color="#1E40AF" />
    </View>
  );
}
