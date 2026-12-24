import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { voiceNoteSource } from './voiceNotes';
import { voiceFileName } from './voiceFile';
import { trNow } from './trNow';
import { logError } from './logError';

/**
 * Play a voice message, one at a time, in every chat of the app (24.12.2026).
 * There were three copies: two of them played on after the chat was closed, over
 * whatever screen came next, and the booking's own chat had none.
 *
 * `chat` names the chat on screen, '' when none: when it closes, turns into
 * another one or the screen is left, the message stops.
 */
export function useVoicePlayer(chat: string) {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const player = useRef<any>(null);
  const playing = useRef('');
  // Each press has its own number: one that is still being read when another
  // came, or the chat closed, starts nothing.
  const press = useRef(0);

  const stop = () => {
    press.current++;
    playing.current = '';
    const p = player.current;
    player.current = null;
    if (p) { try { p.remove(); } catch (_) { /* gone already */ } }
    setPlayingId(null);
  };
  useEffect(() => stop, [chat]);

  /** A press on message `id`: play it, or stop it when it is the one playing. */
  const play = async (m: { audioBase64?: string; audioUrl?: string }, id: string) => {
    // Inline notes only (lib/voiceNotes voiceNoteSource): a URL could point anywhere.
    const src = voiceNoteSource(m);
    if (!src) return;
    const same = playing.current === id;
    stop();
    if (same) return;
    const mine = press.current;
    playing.current = id;
    setPlayingId(id);
    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      // A data URI goes through a temporary file: Android's player is unreliable with it.
      const path = (FileSystem.cacheDirectory || '') + voiceFileName(src, id);
      await FileSystem.writeAsStringAsync(path, src.substring(src.indexOf(',') + 1), { encoding: 'base64' as any });
      if (press.current !== mine) return;
      const p = createAudioPlayer({ uri: path });
      player.current = p;
      let started = false;
      const start = () => {
        if (started || !p.isLoaded) return;
        started = true;
        try { p.volume = 1.0; p.play(); } catch (_) { /* its status says so */ }
      };
      p.addListener('playbackStatusUpdate', (status: any) => {
        if (press.current !== mine) return;
        if (status?.isLoaded) start();
        if (status?.didJustFinish) stop();
      });
      start();
    } catch (err) {
      logError('chat:play', err);
      if (press.current !== mine) return;
      stop();
      Alert.alert(trNow('error'), trNow('audioPlayError'));
    }
  };

  return { playingId, play };
}
