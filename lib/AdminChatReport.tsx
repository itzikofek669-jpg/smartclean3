import React, { useState } from 'react';
import { Linking, TouchableOpacity, View } from 'react-native';
import { T } from './LanguageContext';
import { BTN_SM } from './buttonStyles';
import { reporterOf } from './docShape';
import { trNow } from './trNow';

type Colors = { text: string; sub: string; blue: string; border: string; red: string };

const when = (iso: string): string => {
  const d = new Date(iso);
  return iso && !Number.isNaN(d.getTime()) ? d.toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
};

/**
 * A report from a chat, on its card (24.12.2026): the account it is about, with
 * what is needed to call it; the last messages, as the server copied them; and the
 * block an admin can make from here. `users` is every account (app/admin.tsx), so
 * one that is not there is a deleted one. The website's twin is components/AdminChatReport.
 */
export function AdminChatReport({ report, users, C, onBlock }: { report: any; users: any[]; C: Colors; onBlock: (u: any) => void }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const [open, setOpen] = useState(false);
  const about = reporterOf({ reportedBy: report.targetUid }, users);
  const account = users.find((u) => u.uid === report.targetUid);
  const nameOf = (uid: string) => reporterOf({ reportedBy: uid }, users)?.name || (uid === report.targetUid ? report.target : '') || 'ללא שם';
  const lines: { by: string; at: string; text: string }[] = report.lines ?? [];
  const small = { fontSize: 12, color: C.sub, textAlign: 'right' as const };
  const link = (text: string, address: string) => (
    <T accessibilityRole="link" style={{ fontSize: 13, textAlign: 'right', paddingVertical: 4, color: C.blue, textDecorationLine: 'underline' }} onPress={() => { void Linking.openURL(address).catch(() => {}); }}>{text}</T>
  );
  return (
    <View style={{ gap: 8, marginBottom: 10 }}>
      {!!about && (
        <View style={{ gap: 2 }}>
          <T style={{ fontSize: 13, color: C.text, textAlign: 'right' }}>על מי הדיווח: {about.gone ? trNow('repGone') : about.name || 'ללא שם'}</T>
          {!!about.phone && link(about.phone, `tel:${about.phone}`)}
          {!!about.email && link(about.email, `mailto:${about.email}`)}
        </View>
      )}
      {lines.length ? (
        <>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ paddingVertical: 6 }}>
            <T style={{ fontSize: 13, fontWeight: '800', color: C.blue, textAlign: 'right' }}>ההודעות האחרונות ({lines.length})</T>
          </TouchableOpacity>
          {open && lines.map((l, i) => (
            <View key={i} style={{ borderTopWidth: 1, borderColor: C.border, paddingTop: 6, gap: 2 }}>
              <T style={small}>{nameOf(l.by)}{when(l.at) ? ` · ${when(l.at)}` : ''}</T>
              <T style={{ fontSize: 13, color: C.text, lineHeight: 19, textAlign: 'right' }}>{l.text}</T>
            </View>
          ))}
        </>
      ) : <T style={small}>ההודעות לא צורפו.</T>}
      {!!account && (account.blocked === true
        ? <T style={small}>החשבון חסום.</T>
        : (
          <TouchableOpacity accessibilityRole="button" onPress={() => onBlock(account)} style={{ ...BTN_SM, borderWidth: 1, borderColor: C.red }}>
            <T style={{ fontSize: 13, fontWeight: '800', color: C.red }}>חסימת {account.name || 'המשתמש'}</T>
          </TouchableOpacity>
        ))}
    </View>
  );
}
