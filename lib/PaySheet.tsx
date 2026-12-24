/**
 * How the client pays the provider (Ofek, 23.12.2026), from the banner, the
 * booking's own card and the Bit card of the chat: the amount, her ways, and "I
 * paid". The website's is components/PaySheet.tsx, with the same props.
 *
 * What a press opens and copies, and why nothing more is possible in Bit and
 * PayBox, is in lib/payWays.ts. Her details come from the server and live in
 * this sheet's state only (lib/payDetails.ts).
 *
 * While a request she sent from her own Bit or PayBox stands, it opens on that
 * one (lib/PayAsked), and all the ways are a press further (24.12.2026).
 *
 * "Did you pay?" is asked inside the sheet: iPhone refuses a second Modal over
 * this one, and an Alert under a closing sheet is dropped.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Clipboard, Linking, TouchableOpacity, View } from 'react-native';
import { doc, runTransaction } from 'firebase/firestore';
import { within } from './within';
import { SettleSheet } from './SettleSheet';
import { jobGone } from './bookingSlot';
import { shapeJob } from './docShape';
import { db } from './firebase';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { logError } from './logError';
import { PayAsked } from './PayAsked';
import { loadPayDetails } from './payDetails';
import { amountDue, amountText, askedNow, copyFor, detailsMissing, linkOf, openAddress, paidAnswer, payDone, payQuestion, payWaysOf, type PayDetails, type PayQuestion, type PayWay } from './payWays';
import { CopyRow, payLook, PayHead, SAVE_WAIT_MS } from './settleParts';
import { settleWords } from './settleWords';

/** Where the sheet opens while a request of hers stands: on "did you pay?", or on all the ways. Without it, on the request. */
export type PayAt = 'paid' | 'ways';

export interface PaySheetProps {
  /** As it is now (lib/liveJob), not as it was at the press. */
  b: any;
  /** As the line on the banner was pressed (lib/ClientJobBanner). */
  at?: PayAt;
  onClose: () => void;
  /** Paid — marked here, or settled elsewhere meanwhile: the toast's words. The caller closes it. */
  onMarked: (msg: string) => void;
  onChat: (b: any) => void;
  /** The home screen shows it in its turn (useWindowQueue); elsewhere it is up while mounted. */
  visible?: boolean;
  onShow?: () => void;
}

export function PaySheet({ b, at, onClose, onMarked, onChat, visible, onShow }: PaySheetProps) {
  const C = useAppColors();
  const { t, lang } = useLanguage();
  const w = settleWords(lang);
  const [details, setDetails] = useState<PayDetails | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [picked, setPicked] = useState<PayWay | null>(null);
  // "Did you pay ₪240 with Bit?", as it was put (lib/payWays payQuestion): what is
  // saved is what it said, whatever the booking became since.
  const [asking, setAsking] = useState<PayQuestion | null>(() => {
    const now = at === 'paid' ? askedNow(b) : null;
    return now && payQuestion(b, now.way);
  });
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  // What is on the clipboard now: its button says so, and the steps under Bit are
  // written by it ('amount' by the press on Bit, 'amount!' by its own link).
  const [copied, setCopied] = useState('');
  // Two presses in the same frame both read `saving` as false.
  const busy = useRef(false);

  // Her request: held while "I paid" is saved, as the amount is (below). All her
  // ways are shown when there is none; once shown they stay, and one that comes
  // meanwhile is a line over them: a client who is paying is not taken off the
  // way they pressed.
  const stands = askedNow(b);
  const [held, setHeld] = useState(stands);
  const asked = saving ? held : stands;
  const [all, setAll] = useState(at === 'ways' || !asked);
  // Paid or called off: the sheet goes (below), and her details are not asked for on its way out.
  if (!asked && !all && !payDone(b) && !jobGone(b)) setAll(true);

  const id = String(b?.id ?? '');
  // Not for a request that stands: nothing of hers is needed to approve it.
  useEffect(() => {
    if (!all) return;
    let here = true;
    loadPayDetails(id).then(
      (d) => { if (here) setDetails(d); },
      (err) => { logError('paySheet:details', err); if (here) setLoadFailed(true); },
    );
    return () => { here = false; };
  }, [id, tries, all]);

  const name = String(b?.cleanerName || t.cleanerLabel);
  // While it is being saved, the amount that was asked about: the booking may come
  // back with the mark on it before the answer does, and nothing would be due.
  const due = amountDue(b);
  const amount = saving && asking ? asking.amount : due;
  const loading = all && !details && !loadFailed;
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
    setHeld(asked); setSaving(true); setSaveFailed(false);
    try {
      // A transaction and not a plain write: offline, that one waits without a
      // word for the network, and the card would say "paid" on this phone alone.
      // The booking is read first: marked meanwhile on another phone, there is nothing
      // to write, and a mark is never taken back down (lib/payWays paidAnswer).
      await within(SAVE_WAIT_MS, runTransaction(db, async (tx) => {
        const ref = doc(db, 'bookings', id);
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('paySheet: no such booking');
        const said = paidAnswer(shapeJob(snap.data()), asking);
        if (said) tx.update(ref, { ...said });
      }));
      onMarked(w.marked);
    } catch (err) {
      logError('paySheet:mark', err);
      setSaveFailed(true);
    }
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

  const { quiet, line, note, wayBtn, wayText, mainBtn, mainText } = payLook(C);
  const row = (key: string, label: string, value: string, isNumber = true, said = label) => (
    <CopyRow key={key} label={label} value={value} isNumber={isNumber} said={said} done={copied === key} copy={w.copy} copied={w.copied} onCopy={() => copy(key, value)} />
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
      <PayHead C={C} title={w.payTo(name)} amount={amount > 0 ? amountText(amount) : ''} done={copied === 'amount!'} copy={w.copyAmount} copied={w.copied} onCopy={all ? () => copy('amount!', amountText(amount)) : undefined} />

      {!!asked && (all
        ? <View style={note}><T accessibilityLiveRegion="polite" style={line}>{w.askedOnce(asked.way)}</T></View>
        : <PayAsked asked={asked} asking={!!asking} busy={saving} onPaid={() => setAsking(payQuestion(b, asked.way))} onOther={() => { setAll(true); back(); }} />)}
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
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ busy: saving, disabled: saving }} disabled={saving} onPress={mark} style={{ ...mainBtn, marginTop: 10, opacity: saving ? 0.5 : 1 }}>
            <T style={mainText}>{saving ? '…' : w.yesPaid}</T>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" disabled={saving} onPress={() => { setAsking(null); setSaveFailed(false); }} style={{ alignItems: 'center', paddingVertical: 10, marginTop: 6 }}>
            <T style={quiet}>{w.notYet}</T>
          </TouchableOpacity>
          {saveFailed && <T accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '700', color: '#B91C1C', textAlign: 'center', marginTop: 10 }}>{w.markFailed}</T>}
        </View>
      ) : all && (
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !marks }} disabled={!marks} onPress={() => marks && setAsking(payQuestion(b, marks))}
          style={{ ...mainBtn, marginTop: 14, opacity: marks ? 1 : 0.5 }}>
          <T style={mainText}>{marks === 'cash' ? w.iPaidCash : w.iPaid}</T>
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
