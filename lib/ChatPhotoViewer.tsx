import React, { useState } from 'react';
import { Modal, ScrollView, TouchableOpacity, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import HeaderButton from './HeaderButton';
import { useWindowBar } from './ownWindow';
import { trNow } from './trNow';

/**
 * A chat photo on the whole screen, the same in every chat (24.12.2026). Draw it
 * INSIDE the window the chat is in: an iPhone shows no Modal beside one that is
 * already up, so on the approval screen the photo opened under it.
 *
 * One more than twice as high as it is wide — a long screenshot — is as wide as the
 * screen and scrolls: made to fit, its words were a few pixels high. As on the
 * website (pages/Messages PhotoView).
 */
export function ChatPhotoViewer({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  // An iPad's own window has its buttons where a photo has its "close" (lib/ownWindow).
  const windowBar = useWindowBar();
  const across = Math.min(useWindowDimensions().width, 1080);
  const [tall, setTall] = useState<{ uri: string; ratio: number } | null>(null);
  return (
    <Modal visible={!!uri} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', alignItems: 'center', justifyContent: 'center' }} activeOpacity={1} onPress={onClose}>
        {/* Its own dark ground: over a light photo as long as the screen it was white on white (31.12.2026). */}
        <HeaderButton label={trNow('closeBtn')} onPress={onClose} tint="#2E2E2E" style={{ position: 'absolute', top: 50 + windowBar, end: 20, zIndex: 10 }} />
        {!uri ? null : tall?.uri === uri ? (
          <ScrollView style={{ alignSelf: 'stretch' }} contentContainerStyle={{ alignItems: 'center' }}>
            <TouchableOpacity activeOpacity={1} onPress={onClose}>
              <Image source={{ uri }} style={{ width: across, height: Math.round(across * tall.ratio) }} contentFit="contain" />
            </TouchableOpacity>
          </ScrollView>
        ) : (
          <Image source={{ uri }} style={{ width: '92%', height: '75%' }} contentFit="contain"
            onLoad={({ source }) => { if (source.height > 2 * source.width) setTall({ uri, ratio: source.height / source.width }); }} />
        )}
      </TouchableOpacity>
    </Modal>
  );
}
