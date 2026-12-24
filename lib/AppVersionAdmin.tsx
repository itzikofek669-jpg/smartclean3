import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, TouchableOpacity, View } from 'react-native';
import { doc, getDocFromServer, setDoc } from 'firebase/firestore';
import * as Application from 'expo-application';
import { db } from './firebase';
import { T } from './LanguageContext';
import { within } from './within';
import { SAVE_WAIT_MS } from './statusChange';
import TextInput from './DirTextInput';

/**
 * Admin tool: the oldest app build still allowed on Android, and where to get a
 * new one. Older builds show an update screen (lib/VersionGate, rule in
 * lib/versionRule). Stored in the public `settings/appVersion` document —
 * firestore.rules lets everyone read that one document and only an admin write
 * it, numbers and an https link only. The website's admin has the same tool
 * (src/components/AppVersionAdmin.tsx).
 *
 * Android build numbers are 1000 + the CI run number: build 236 is 1236.
 * No iPhone field: the iOS build number was "1" on every build until 24.12.2026,
 * so an iPhone minimum would lock those out (review 13.11.2026). The gate ignores a
 * minimum more than 500 builds ahead (a typo), and saving asks first — the
 * admin's own app is behind the same gate.
 *
 * Nothing is saved before what is stored was read from the server (24.12.2026):
 * the whole document is written, so an empty field after a read that failed took
 * the minimum off without a question. Taking it off, or down, is asked about.
 *
 * Styles come from the admin screen, so the card matches its neighbours.
 */
// Hebrew only: the admin screens stay in Hebrew (Ofek, 12.11.2026).
const tx = {
  title: 'גרסה מינימלית של האפליקציה (אנדרואיד)',
  android: 'בילד מינימלי לאנדרואיד (למשל 1237 = בילד 237)',
  url: 'קישור להורדת הגרסה החדשה (https)',
  save: 'שמירה',
  saved: 'נשמר. גרסאות ישנות יותר יתבקשו לעדכן.',
  failed: 'השמירה נכשלה',
  bad: 'מספר בילד לא תקין או קישור שלא מתחיל ב-https://',
  confirmTitle: 'חסימת גרסאות ישנות',
  confirm: (n: number) => `כל אנדרואיד עם בילד נמוך מ-${n} (בילד ${n - 1001} ומטה ב-CI) יקבל מסך "יש גרסה חדשה" ולא יוכל להמשיך בלי לעדכן. להמשיך?`,
  yes: 'כן, לשמור',
  no: 'ביטול',
  loading: 'טוען את מה ששמור…',
  notLoaded: 'מה ששמור לא נטען, ולכן אי אפשר לשמור כאן כרגע.',
  again: 'נסה שוב',
  lower: (was: number, n: number | null) => `עכשיו נחסמות גרסאות ישנות מ-${was}. ${n === null ? 'אחרי השמירה אף גרסה לא תיחסם.' : `אחרי השמירה ייחסמו רק גרסאות ישנות מ-${n}.`} להמשיך?`,
  hint: 'ריק = בלי חסימה. גרסאות עד בילד 236 לא מכירות את המסך הזה — להן שולחים התראה לכל המשתמשים.',
  mine: 'הבילד במכשיר הזה',
};

const toBuild = (v: string): number | null | false => {
  const x = v.trim();
  if (!x) return null;
  return /^\d{1,7}$/.test(x) ? Number(x) : false;
};

export default function AppVersionAdmin({ s, C }: { s: any; C: any }) {
  const [android, setAndroid] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  // The minimum as stored; undefined until the server has said (no document: null).
  const [was, setWas] = useState<number | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    within(SAVE_WAIT_MS, getDocFromServer(doc(db, 'settings', 'appVersion'))).then(snap => {
      const d: any = snap.data() || {};
      const min = typeof d.minAndroidBuild === 'number' ? d.minAndroidBuild : null;
      setAndroid(min === null ? '' : String(min));
      setUrl(typeof d.updateUrl === 'string' ? d.updateUrl : '');
      setWas(min);
    }).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const write = async (a: number | null, u: string) => {
    setBusy(true);
    setNote('');
    try {
      // Whole document, not merged: clearing a field removes the block.
      await setDoc(doc(db, 'settings', 'appVersion'), {
        ...(a !== null ? { minAndroidBuild: a } : {}),
        ...(u ? { updateUrl: u } : {}),
        updatedAt: new Date().toISOString(),
      });
      setWas(a);
      setNote(tx.saved);
    } catch {
      setNote(tx.failed);
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const a = toBuild(android);
    const u = url.trim();
    if (a === false || (a !== null && a < 1000) || (u && !/^https:\/\/\S+$/i.test(u)) || u.length > 500) { setNote(tx.bad); return; }
    if (was === undefined) return;
    const less = was !== null && (a === null || a < was);
    const ask = less ? tx.lower(was, a) : a !== null ? tx.confirm(a) : '';
    if (!ask) { void write(a, u); return; }
    Alert.alert(less ? tx.title : tx.confirmTitle, ask, [
      { text: tx.no, style: 'cancel' },
      { text: tx.yes, style: 'destructive', onPress: () => { void write(a, u); } },
    ]);
  };

  return (
    <View style={s.card}>
      <T style={s.cardTitle}>{tx.title}</T>
      <T style={s.fieldLabel}>{tx.android}</T>
      <TextInput accessibilityLabel={tx.android} style={[s.input, { textAlign: 'left' }]} editable={was !== undefined} value={android} onChangeText={setAndroid} keyboardType="number-pad" maxLength={7} />
      <T style={s.fieldLabel}>{tx.url}</T>
      <TextInput accessibilityLabel={tx.url} style={[s.input, { textAlign: 'left' }]} editable={was !== undefined} value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={500} placeholder="https://" placeholderTextColor={C.sub} />
      <TouchableOpacity style={[s.bigBtn, (busy || was === undefined) && { opacity: 0.6 }]} onPress={save} disabled={busy || was === undefined}>
        <T style={s.bigBtnText}>{tx.save}</T>
      </TouchableOpacity>
      <T style={[s.fieldLabel, { marginTop: 10 }]}>{was === undefined ? (failed ? tx.notLoaded : tx.loading) : note || tx.hint}</T>
      {was === undefined && failed && (
        <TouchableOpacity onPress={() => { setFailed(false); load(); }} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <T style={{ color: C.blue, fontWeight: '800', fontSize: 14 }}>{tx.again}</T>
        </TouchableOpacity>
      )}
      {Platform.OS === 'android' && (
        <T style={[s.fieldLabel, { marginTop: 4 }]}>{tx.mine}: {Application.nativeBuildVersion ?? '—'}</T>
      )}
    </View>
  );
}
