/**
 * How the client pays the provider (Ofek, 23.12.2026), from the banner, the
 * booking's own card and the Bit card of the chat: the amount, her ways, and "I
 * paid". The website's is components/PaySheet.tsx, with the same props.
 *
 * What a press opens and copies, and why nothing more is possible in Bit and
 * PayBox, is in lib/payWays.ts. Her details come from the server and live in
 * this sheet's state only (lib/payDetails.ts).
 *
 * "Did you pay?" is asked inside the sheet: iPhone refuses a second Modal over
 * this one, and an Alert under a closing sheet is dropped.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Clipboard, Linking, TouchableOpacity, View } from 'react-native';
import { doc, runTransaction } from 'firebase/firestore';
import { SettleSheet } from './SettleSheet';
import { jobGone } from './bookingSlot';
import { BTN, BTN_SM } from './buttonStyles';
import { shapeJob } from './docShape';
import { db } from './firebase';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { logError } from './logError';
import { loadPayDetails } from './payDetails';
import { amountDue, amountText, copyFor, detailsMissing, linkOf, openAddress, paidAnswer, payDone, payQuestion, payWaysOf, type PayDetails, type PayQuestion, type PayWay } from './payWays';
import { settleWords } from './settleWords';

export interface PaySheetProps {
  /** As it is now (lib/liveJob), not as it was at the press. */
  b: any;
  onClose: () => void;
  /** Paid — marked here, or settled elsewhere meanwhile: the toast's words. The caller closes it. */
  onMarked: (msg: string) => void;
  onChat: (b: any) => void;
  /** The home screen shows it in its turn (useWindowQueue); elsewhere it is up while mounted. */
  visible?: boolean;
  onShow?: () => void;
}

/** How long "I paid" waits for its answer: on a bad line it may never come, and the sheet must not stay locked. */
const SAVE_WAIT_MS = 12000;

export function PaySheet({ b, onClose, onMarked, onChat, visible, onShow }: PaySheetProps) {
  const C = useAppColors();
  const { t, lang } = useLanguage();
  const w = settleWords(lang);
  const [details, setDetails] = useState<PayDetails | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [picked, setPicked] = useState<PayWay | null>(null);
  // "Did you pay ₪240 with Bit?", as it was put (lib/payWays payQuestion): what is
  // saved is what it said, whatever the booking became since.
  const [asking, setAsking] = useState<PayQuestion | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  // What is on the clipboard now: its button says so, and the steps under Bit are
  // written by it ('amount' by the press on Bit, 'amount!' by its own link).
  const [copied, setCopied] = useState('');
  // Two presses in the same frame both read `saving` as false.
  const busy = useRef(false);

  const id = String(b?.id ?? '');
  useEffect(() => {
    let here = true;
    loadPayDetails(id).then(
      (d) => { if (here) setDetails(d); },
      (err) => { logError('paySheet:details', err); if (here) setLoadFailed(true); },
    );
    return () => { here = false; };
  }, [id, tries]);

  const name = String(b?.cleanerName || t.cleanerLabel);
  // While it is being saved, the amount that was asked about: the booking may come
  // back with the mark on it before the answer does, and nothing would be due.
  const due = amountDue(b);
  const amount = saving && asking ? asking.amount : due;
  const loading = !details && !loadFailed;
  // Not one way before her answer: a press would open Bit without her link. When
  // it did not come: the booked one.
  const ways = details ? details.ways : loadFailed ? payWaysOf(null, b?.payment) : [];
  const way = picked && ways.includes(picked) ? picked : null;
  const inApp = way === 'bit' || way === 'paybox';
  // What "I paid" is about: the way pressed, or the first. The question names it.
  const marks = way ?? ways[0];

  const copy = (key: string, text: string) => { Clipboard.setString(text); setCopied(key); };
  const open = (which: PayWay) => {
    const c = copyFor(which, details, amount);
    if (c) copy(c.what, c.text);
    const address = openAddress(which, details);
    setOpenFailed(false);
    // React Native's own error quotes the address, which may be her personal link.
    if (address) Linking.openURL(address).catch(() => { logError('paySheet:open', new Error(`did not open: ${which}`)); setOpenFailed(true); });
  };
  const pick = (which: PayWay) => { setPicked(which); setAsking(null); setSaveFailed(false); open(which); };

  const mark = async () => {
    if (busy.current || !asking) return;
    busy.current = true;
    setSaving(true); setSaveFailed(false);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        // A transaction and not a plain write: offline, that one waits without a
        // word for the network, and the card would say "paid" on this phone alone.
        // The booking is read first: marked meanwhile on another phone, there is nothing
        // to write, and a mark is never taken back down (lib/payWays paidAnswer).
        runTransaction(db, async (tx) => {
          const ref = doc(db, 'bookings', id);
          const snap = await tx.get(ref);
          if (!snap.exists()) throw new Error('paySheet: no such booking');
          const said = paidAnswer(shapeJob(snap.data()), asking);
          if (said) tx.update(ref, { ...said });
        }),
        new Promise((_, no) => { timer = setTimeout(() => no(new Error('no answer')), SAVE_WAIT_MS); }),
      ]);
      onMarked(w.marked);
    } catch (err) {
      logError('paySheet:mark', err);
      setSaveFailed(true);
    }
    clearTimeout(timer);
    busy.current = false;
    setSaving(false);
  };
  const close = () => { if (!busy.current) onClose(); };

  const back = () => { setPicked(null); setAsking(null); setSaveFailed(false); setOpenFailed(false); };

  // More time was approved while it is open, or a part was marked on another
  // phone: what was copied, and asked about, is another amount. From the start.
  const [seen, setSeen] = useState(due);
  if (due !== seen && !saving) { setSeen(due); back(); setCopied(''); }

  // Settled elsewhere while it is open — she pressed "received", he marked it on
  // another phone — or called off, or gone: there is nothing left to pay here.
  const paid = payDone(b);
  const over = paid || jobGone(b);
  useEffect(() => {
    if (!over || saving) return;
    if (paid && visible !== false) onMarked(w.paid);
    else onClose();
    // On the news alone: the callers' closures are fresh on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, saving]);

  const quiet = { fontSize: 14, fontWeight: '700' as const, color: '#475569', textAlign: 'center' as const };
  const line = { fontSize: 14, fontWeight: '600' as const, color: '#042C53', lineHeight: 21, textAlign: 'right' as const };
  const note = { backgroundColor: '#EEF5FC', borderRadius: 12, padding: 12, marginTop: 12 };
  // One way under the other, the first of them filled.
  const wayBtn = (on: boolean) => ({ ...BTN, minHeight: 48, borderWidth: 1.5, marginTop: 8, borderColor: on ? C.blue : C.blueBorder, backgroundColor: on ? C.blue : C.white });
  const wayText = (on: boolean) => ({ fontSize: 16, fontWeight: '800' as const, color: on ? '#fff' : C.blue, textAlign: 'center' as const });
  // A value to type elsewhere, with its own "copy": numbers stay left to right.
  const row = (key: string, label: string, value: string, isNumber = true, said = label) => (
    <View key={key} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10, backgroundColor: '#EEF5FC', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 }}>
      <View style={{ flex: 1 }}>
        {!!label && <T style={{ fontSize: 12.5, fontWeight: '600', color: '#475569', textAlign: 'right' }}>{label}</T>}
        <T selectable style={{ fontSize: 16, fontWeight: '800', color: '#042C53', textAlign: 'right' }}>{isNumber ? `\u2066${value}\u2069` : value}</T>
      </View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${copied === key ? w.copied : w.copy} ${said}`} onPress={() => copy(key, value)}
        style={{ ...BTN_SM, paddingHorizontal: 14, borderWidth: 1.5, borderColor: copied === key ? '#D1FAE5' : '#B5D4F4', backgroundColor: copied === key ? '#D1FAE5' : '#fff' }}>
        <T style={{ fontSize: 14, fontWeight: '800', color: copied === key ? '#065F46' : '#185FA5', textAlign: 'center' }}>{copied === key ? w.copied : w.copy}</T>
      </TouchableOpacity>
    </View>
  );

  // Not loaded: said above, with "try again". Nothing is said about what she gave.
  const missing = !!details && !!way && detailsMissing(way, details);
  const link = inApp ? linkOf(way, details) : '';
  const phone = inApp && !link && details ? details.phone : '';
  const steps: string[] = [];
  if (inApp) {
    // "Copied" only while it is really what the clipboard holds; what to do in the
    // app, always: it went with the first press on another "copy" (24.12.2026).
    const said = (now: boolean, copiedNow: string, how: string) => steps.push(now ? `${copiedNow} ${how}` : how);
    if (link && amount > 0) said(copied.startsWith('amount'), w.amountCopied, w.stepsLink(way, name, amount));
    if (phone && amount > 0) said(copied === 'phone', w.phoneCopied, w.stepsPhone(way, amount));
    if (phone && details?.phoneFromProfile) steps.push(w.profilePhone(way));
    steps.push(w.checkName(name));
  }
  const rows = way === 'bank' && details && !missing
    ? [
      !!details.bankName && row('bankName', w.bankHolder, details.bankName, false),
      !!details.bankNum && row('bankNum', w.bankNum, details.bankNum),
      !!details.bankBranch && row('bankBranch', w.bankBranch, details.bankBranch),
      row('bankAccount', w.bankAccount, details.bankAccount),
    ]
    : phone ? [row('phone', '', phone, true, t.phoneLabel)] : [];

  return (
    <SettleSheet visible={visible} onShow={onShow} onBack={close} onBackdrop={close}>
      <T accessibilityRole="header" style={{ fontSize: 18, fontWeight: '800', color: C.textDark, textAlign: 'center' }}>{w.payTo(name)}</T>
      {amount > 0 && (
        <>
          <T style={{ fontSize: 34, fontWeight: '900', color: C.textDark, textAlign: 'center', marginTop: 4 }}>{`\u2066₪${amountText(amount)}\u2069`}</T>
          <TouchableOpacity accessibilityRole="button" onPress={() => copy('amount!', amountText(amount))} hitSlop={{ top: 6, bottom: 8, left: 16, right: 16 }} style={{ alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 12, marginTop: 2, marginBottom: 6 }}>
            <T accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '700', color: C.blue, textAlign: 'center' }}>{copied === 'amount!' ? `✓ ${w.copied}` : w.copyAmount}</T>
          </TouchableOpacity>
        </>
      )}

      {loading && (
        <View style={{ ...note, alignItems: 'center', gap: 6 }}>
          <ActivityIndicator color={C.blue} />
          <T accessibilityLiveRegion="polite" style={{ ...line, textAlign: 'center' }}>{w.loading}</T>
        </View>
      )}
      {loadFailed && !details && (
        <View style={{ ...note, backgroundColor: '#FEF2F2' }}>
          <T accessibilityLiveRegion="polite" style={{ ...line, color: '#991B1B' }}>{w.loadFailed}</T>
          <TouchableOpacity accessibilityRole="button" disabled={saving} onPress={() => { back(); setLoadFailed(false); setTries((n) => n + 1); }} style={{ ...wayBtn(false), minHeight: 44, marginTop: 10 }}>
            <T style={{ ...wayText(false), fontSize: 15 }}>{w.retry}</T>
          </TouchableOpacity>
        </View>
      )}

      {/* Her ways, one under the other; once one was pressed, only that one. */}
      {ways.filter((x) => !way || x === way).map((x) => {
        const on = !!way || x === ways[0];
        const opens = !!way && inApp;
        return (
          <TouchableOpacity key={x} activeOpacity={0.85} accessibilityRole="button" accessibilityState={opens ? { disabled: saving } : { expanded: !!way, disabled: saving }} disabled={saving}
            onPress={() => (!way ? pick(x) : opens ? open(x) : back())} style={wayBtn(on)}>
            <T style={wayText(on)}>{opens ? w.openApp(x) : w.way(x)}</T>
          </TouchableOpacity>
        );
      })}

      {openFailed && <View style={{ ...note, backgroundColor: '#FEF2F2' }}><T accessibilityLiveRegion="polite" style={{ ...line, color: '#991B1B' }}>{w.openFailed}</T></View>}
      {missing && !!way && (
        <View style={note}>
          <T accessibilityLiveRegion="polite" style={line}>{w.noDetails(way)}</T>
          <TouchableOpacity accessibilityRole="button" disabled={saving} onPress={() => onChat(b)} style={{ ...wayBtn(false), minHeight: 44, marginTop: 10 }}>
            <T style={{ ...wayText(false), fontSize: 15 }}>{t.chatBtn}</T>
          </TouchableOpacity>
        </View>
      )}
      {steps.length > 0 && <View style={note}>{steps.map((x) => <T key={x} accessibilityLiveRegion="polite" style={line}>{x}</T>)}</View>}
      {rows.length > 0 && <View style={{ gap: 8, marginTop: 12 }}>{rows}</View>}

      {asking ? (
        <View style={{ marginTop: 14, paddingTop: 14, paddingHorizontal: 12, paddingBottom: 12, borderRadius: 12, backgroundColor: '#ECFDF5' }}>
          <T accessibilityLiveRegion="polite" style={{ fontSize: 16, fontWeight: '800', lineHeight: 23, color: '#042C53', textAlign: 'center' }}>{w.askPaid(asking.way, asking.amount)}</T>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ busy: saving, disabled: saving }} disabled={saving} onPress={mark} style={{ ...BTN, minHeight: 50, marginTop: 10, backgroundColor: C.green, opacity: saving ? 0.5 : 1 }}>
            <T style={{ fontSize: 17, fontWeight: '900', color: '#fff', textAlign: 'center' }}>{saving ? '…' : w.yesPaid}</T>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" disabled={saving} onPress={() => { setAsking(null); setSaveFailed(false); }} style={{ alignItems: 'center', paddingVertical: 10, marginTop: 6 }}>
            <T style={quiet}>{w.notYet}</T>
          </TouchableOpacity>
          {saveFailed && <T accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '700', color: '#B91C1C', textAlign: 'center', marginTop: 10 }}>{w.markFailed}</T>}
        </View>
      ) : (
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !marks }} disabled={!marks} onPress={() => marks && setAsking(payQuestion(b, marks))}
          style={{ ...BTN, minHeight: 50, marginTop: 14, backgroundColor: C.green, opacity: marks ? 1 : 0.5 }}>
          <T style={{ fontSize: 17, fontWeight: '900', color: '#fff', textAlign: 'center' }}>{marks === 'cash' ? w.iPaidCash : w.iPaid}</T>
        </TouchableOpacity>
      )}
      {!!way && !asking && ways.length > 1 && (
        <TouchableOpacity accessibilityRole="button" onPress={back} style={{ alignItems: 'center', paddingVertical: 10, marginTop: 6 }}>
          <T style={quiet}>{w.otherWays}</T>
        </TouchableOpacity>
      )}
    </SettleSheet>
  );
}

export default PaySheet;
