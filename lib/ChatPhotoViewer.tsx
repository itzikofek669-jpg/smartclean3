import React from 'react';
import { Modal, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import HeaderButton from './HeaderButton';
import { trNow } from './trNow';

/**
 * A chat photo on the whole screen, the same in every chat (24.12.2026). Draw it
 * INSIDE the window the chat is in: an iPhone shows no Modal beside one that is
 * already up, so on the approval screen the photo opened under it.
 */
export function ChatPhotoViewer({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  return (
    <Modal visible={!!uri} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', alignItems: 'center', justifyContent: 'center' }} activeOpacity={1} onPress={onClose}>
        <HeaderButton label={trNow('closeBtn')} onPress={onClose} style={{ position: 'absolute', top: 50, end: 20, zIndex: 10 }} />
        {!!uri && <Image source={{ uri }} style={{ width: '92%', height: '75%' }} contentFit="contain" />}
      </TouchableOpacity>
    </Modal>
  );
}
