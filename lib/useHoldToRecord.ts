import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useAudioRecorder, setAudioModeAsync, AudioModule } from 'expo-audio';
import { MAX_VOICE_SECONDS, VOICE_RECORDING, readVoiceNote } from './voiceNotes';
import { heldLongEnough, secondsHeld, stopFailed, failureCode, voiceClock } from './voiceHold';
import { trNow } from './trNow';
import { useScreenReader } from './useScreenReader';
import { logError } from './logError';

type Phase = 'idle' | 'starting' | 'recording' | 'stopping';

/**
 * Press and hold to record a voice note, let go to send — the one copy every
 * chat uses (9.12.2026). There were four, one per chat screen, and each failed
 * in its own way:
 *
 * - A finger lifted while the recorder was still getting ready left it
 *   prepared. Android refuses to prepare twice, so every later press in that
 *   chat did nothing at all, silently.
 * - A tap recorded a fraction of a second. Android cannot finish a file that
 *   short; what was sent did not play, or the send failed.
 * - The thread line (last message, unread) was written in the same step as the
 *   note itself, so when only that failed the person was told the note had not
 *   gone — and it had. `send` owns that now: it throws only when the note was
 *   not saved.
 * - The alert said only "failed". It now ends with the reason's code.
 *
 * At MAX_VOICE_SECONDS it stops and is sent by itself, as on the website
 * (24.12.2026): a longer note was refused only once the finger was lifted, and
 * everything said was lost. `clock` is how long it has been, for the pill.
 *
 * With a screen reader on the button is pressed, not held (lib/ChatField): the
 * first press calls start, the next one stop.
 *
 * `send` gets the note as a data URI and writes it; it throws when it failed.
 * `where` names the screen in development logs. `chat` names the chat on
 * screen, '' when none: when it closes or turns into another one under a
 * finger still on the mic, that recording is dropped — never sent, and never
 * to another chat.
 */
export function useHoldToRecord(send: (audioBase64: string) => Promise<void>, where: string, chat: string) {
  const recorder = useAudioRecorder(VOICE_RECORDING);
  const reader = useScreenReader();
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const phase = useRef<Phase>('idle');
  const held = useRef(false);
  const startedAt = useRef(0);
  const micReady = useRef(false);
  // Settles when the last note has been stopped and read (phase back to idle).
  const stopping = useRef<Promise<void>>(Promise.resolve());
  // The latest `send`: it closes over the open chat, which can change. stop()
  // takes it at the moment of letting go, so a note goes to the chat it was
  // recorded in even if that chat closes while the file is read (review).
  const sendRef = useRef(send);
  sendRef.current = send;
  const chatRef = useRef(chat);
  chatRef.current = chat;
  // The chat the running recording was started in.
  const recChat = useRef('');

  // Only CHECKED, never asked: asking popped the system microphone dialog the
  // moment a screen opened. Not yet allowed: the first press asks.
  useEffect(() => {
    AudioModule.getRecordingPermissionsAsync()
      .then((p) => { if (p.granted) micReady.current = true; })
      .catch(() => {});
  }, []);

  // Let go of the recorder, whatever state it is in. On a recorder that was
  // prepared and never started, Android's stop fails inside and releases it;
  // that failure is the point, not an error.
  const release = async () => {
    try { await recorder.stop(); } catch (_) { /* nothing to stop */ }
  };

  const done = () => { phase.current = 'idle'; setRecording(false); };
  // Into 'stopping'; the function it returns frees it (back to idle) and lets
  // a hold that began meanwhile go on.
  const beginStopping = () => {
    phase.current = 'stopping';
    clearInterval(timer.current);
    setRecording(false);
    let freed = () => {};
    stopping.current = new Promise<void>((resolve) => { freed = resolve; });
    return () => { phase.current = 'idle'; freed(); };
  };
  const holdHint = () => Alert.alert(trNow(reader ? 'pressToRecord' : 'holdToRecord'));
  const failed = (step: string, err: unknown, key = 'audioSendError') => {
    logError(`${where}:${step}`, err);
    Alert.alert(trNow('error'), trNow(key) + failureCode(err));
  };

  const start = async () => {
    // Before the busy check: a press while the last one is still getting ready
    // (the permission dialog took the first touch, then a fresh hold) is the
    // finger start() is waiting for. Outside 'starting' nothing reads it (review).
    held.current = true;
    // Still recording from an earlier press: its press-out never came (the mic
    // was hidden or rebuilt under the finger). That recording ran on unseen —
    // it is dropped, never sent; this press starts a new one (review).
    if (phase.current === 'recording') {
      const free = beginStopping();
      await release();
      free();
    }
    // A hold that begins while the last note is still being stopped and read
    // (a fraction of a second) waits for that, then records: dropping it lost
    // a whole note when someone sent two in a row.
    if (phase.current === 'stopping') {
      await stopping.current;
      if (!held.current) return;
    }
    if (phase.current !== 'idle') return;   // still getting the last one ready
    const pressChat = chatRef.current;
    phase.current = 'starting';
    setSeconds(0);
    setRecording(true);                     // at once, not after the setup awaits
    try {
      if (!micReady.current) {
        const perm = await AudioModule.requestRecordingPermissionsAsync();
        if (!perm.granted) { done(); Alert.alert(trNow('error'), trNow('micPermDenied')); return; }
        micReady.current = true;
      }
      // Playback may have switched the session to playback only — switch back.
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      try {
        await recorder.prepareToRecordAsync();
      } catch (_) {
        // Left prepared or running by an earlier press: let it go, once more.
        await release();
        await recorder.prepareToRecordAsync();
      }
      // Lifted while it was getting ready (a tap, or the permission dialog
      // took the touch): nothing to record. The hint only if this is still the
      // chat it was pressed in — not over the chat that replaced it.
      if (!held.current || chatRef.current !== pressChat) {
        await release(); done();
        if (pressChat && chatRef.current === pressChat) holdHint();
        return;
      }
      recorder.record();
      recChat.current = pressChat;
      startedAt.current = Date.now();
      phase.current = 'recording';
      timer.current = setInterval(() => {
        const s = secondsHeld(startedAt.current, Date.now(), MAX_VOICE_SECONDS);
        setSeconds(s);
        // The same as letting go. The lift that comes later finds nothing recording.
        if (s >= MAX_VOICE_SECONDS) void stopRef.current();
      }, 250);
    } catch (err) {
      await release();
      done();
      failed('record', err, 'recordStartError');
    }
  };

  const stopRef = useRef<() => Promise<void>>(async () => {});

  // The recording as a data URI, or null when there is nothing to send (and
  // the person has been told why).
  const readRecording = async (uri: string | null, longEnough: boolean): Promise<string | null> => {
    if (!longEnough) { holdHint(); return null; }
    if (!uri) { failed('stop', { code: 'no-file' }); return null; }
    try {
      return await readVoiceNote(uri);
    } catch (err: any) {
      if (err?.name === 'VoiceNoteTooLongError') Alert.alert(trNow('audioTooLongTitle'), trNow('audioTooLongMsg'));
      else failed('read', err);
      return null;
    }
  };

  const stop = async () => {
    const send = sendRef.current;
    held.current = false;
    if (phase.current !== 'recording') return;   // still starting: start() lets it go
    // Let go just as the chat turned into another one, before the effect below
    // dropped the recording: `send` already writes to the new chat — this
    // note was not recorded for it (review).
    if (chatRef.current !== recChat.current) {
      const free = beginStopping();
      await release();
      free();
      return;
    }
    const free = beginStopping();
    const longEnough = heldLongEnough(startedAt.current, Date.now());
    let uri: string | null = null;
    try {
      const res = await recorder.stop();
      if (longEnough && stopFailed(res)) throw Object.assign(new Error('stop failed'), { code: 'stop-failed' });
      uri = recorder.uri;
    } catch (err) {
      await release();
      free();
      failed('stop', err);
      return;
    }
    // Busy until the file is read: on iOS every recording goes to the same file,
    // and the next press's prepare would empty it under the read (review).
    let audioBase64: string | null = null;
    try {
      audioBase64 = await readRecording(uri, longEnough);
    } finally {
      free();   // the next press may record while this one sends
    }
    if (!audioBase64) return;
    try {
      await send(audioBase64);
    } catch (err) {
      failed('send', err);
    }
  };

  stopRef.current = stop;

  // The chat closed or changed while a finger was still on the mic (Android's
  // back button, a sheet swiped down, a new booking taking the screen): its
  // press-out never comes, so the recorder would keep recording and the next
  // press would send all of it — maybe into another chat (review).
  useEffect(() => {
    held.current = false;   // a press still getting ready lets go by itself
    if (phase.current !== 'recording') return;
    const free = beginStopping();
    void release().finally(free);
  }, [chat]);
  useEffect(() => () => clearInterval(timer.current), []);

  return { recording, start, stop, clock: recording ? voiceClock(seconds, MAX_VOICE_SECONDS) : '' };
}
