/**
 * "Ask for payment" (Ofek, 24.12.2026): how the provider asks the client for the
 * money of a finished job, from her card of it and by itself once she ended it.
 * The website's is components/AskPaySheet.tsx.
 *
 * Bit and PayBox take no amount in a link to a private person, but a request sent
 * from HER app carries it, and the client only approves. So her app is opened with
 * the client's number copied and the amount beside it, and one press tells the
 * client in the chat. A transfer has no request: a reminder is sent. Once the line
 * went, the server notes on the booking which way was asked (notify pay_asked), and
 * the client is not offered to pay the same again beside it (lib/payWays askedNow).
 *
 * What opens, and that no address carries a number or an amount, is lib/payWays.
 * Never log any of the three.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Clipboard, Linking, TouchableOpacity, View } from 'react-native';
import { SettleSheet } from './SettleSheet';
import { jobGone } from './bookingSlot';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { blockWith } from './chatBlock';
import { firstNameOf } from './firstName';
import { logError } from './logError';
import { notify } from './notify';
import { amountDue, amountText, askAddress, askedNow, askPhone, askWaysOf, detailsMissing, type PayDetails, type PayWay } from './payWays';
import { newLineId, sendChatLine } from './sendChatLine';
import { CopyRow, payLook, PayHead, SAVE_WAIT_MS } from './settleParts';
import { settleWords } from './settleWords';
import { trNow } from './trNow';
import { within } from './within';

export interface AskPaySheetProps {
  /** As it is now (lib/liveJob), not as it was at the press. */
  b: any;
  /** The provider: who the line is from. */
  me: { uid: string; name: string };
  /** The ways she set in her profile, as stored. */
  offered: unknown;
  /** Her own payment details; null until they were read, and then nothing is said to be missing. */
  mine: Partial<PayDetails> | null;
  /** The client's number, however it is stored; '' when there is none. */
  phoneOf: (b: any) => Promise<string>;
  onClose: () => void;
  /** The client was told: the toast's words. The caller closes it. */
  onTold: (msg: string) => void;
  onChat: (b: any) => void;
  onAddDetails: () => void;
  /** False while another window of the screen is up (lib/useGone): kept as it is, and back once that has gone. */
  visible?: boolean;
}

/** How long the client's number is waited for: the ways are shown without it then. */
const PHONE_WAIT_MS = 10000;

/**
 * The lines she was not told went, by the job and the words: the message each is,
 * and when it was last tried. One that got no answer may have landed, so another try
 * of it — also after the sheet was closed — is the same message (lib/sendChatLine).
 * For a few minutes only: the same words the next day are a new line, and she was
 * told "sent" when nothing was (24.12.2026).
 */
const untold = new Map<string, { id: string; at: number }>();
const SAME_LINE_MS = 5 * 60_000;
function lineIdOf(key: string): string {
  const before = untold.get(key);
  const id = before && Date.now() - before.at < SAME_LINE_MS ? before.id : newLineId();
  untold.set(key, { id, at: Date.now() });
  return id;
}

/**
 * And the ones that have not ended. A line of the same job with other words waits
 * for them: "I asked in Bit", which was only late, and "I asked in PayBox" reached
 * the client together, to pay twice.
 */
const onTheWay = new Set<{ job: string; text: string; ended: Promise<void> }>();
async function inTurn(job: string, text: string, send: () => Promise<void>): Promise<void> {
  await Promise.all([...onTheWay].filter((x) => x.job === job && x.text !== text).map((x) => x.ended));
  const sent = send();
  const one = { job, text, ended: sent.catch(() => {}) };
  onTheWay.add(one);
  void one.ended.then(() => { onTheWay.delete(one); });
  return sent;
}

export function AskPaySheet({ b, me, offered, mine, phoneOf, onClose, onTold, onChat, onAddDetails, visible }: AskPaySheetProps) {
  const C = useAppColors();
  const { t, lang } = useLanguage();
  const w = settleWords(lang);
  // Digits, '' for "the booking has none"; null while it is read. It is folded into
  // her bookings a moment after each piece of news about them (lib/bookingDetails):
  // the one that was seen stays.
  const known = askPhone(b?.phone);
  const [phone, setPhone] = useState<string | null>(known || null);
  if (known && known !== phone) setPhone(known);
  const [picked, setPicked] = useState<PayWay | null>(null);
  const [sending, setSending] = useState(false);
  // '' | 'no': refused | 'unsure': no answer in time, and it may have gone.
  const [sendFailed, setSendFailed] = useState<'' | 'no' | 'unsure'>('');
  const [openFailed, setOpenFailed] = useState(false);
  // What is on the clipboard now: 'phone', 'amount' by the press on Bit when there is
  // no number, 'amount!' by its own link.
  const [copied, setCopied] = useState('');
  // Two presses in the same frame both read `sending` as false.
  const busy = useRef(false);

  const id = String(b?.id ?? '');
  useEffect(() => {
    if (phone !== null) return;
    let here = true;
    within(PHONE_WAIT_MS, phoneOf(b)).then(askPhone, (err) => { logError('askPay:phone', err); return ''; })
      .then((x) => { if (here) setPhone(x); });
    return () => { here = false; };
    // Once for the job: the callers' closures are fresh on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const named = String(b?.clientName || '').trim();
  const name = named || String(t.clientWord);
  const amount = amountDue(b);
  // A request of hers that still stands: said, so that she does not send it twice by mistake.
  const asked = askedNow(b);
  const loading = phone === null;
  const all = askWaysOf(offered, b?.payment);
  // Not one way before the number: a press would copy the amount in its place.
  const ways = loading ? [] : all;
  const way = picked && ways.includes(picked) ? picked : null;
  const inApp = way === 'bit' || way === 'paybox';
  // Nothing to send a client to: the reminder says that her account is on the booking.
  const missing = way === 'bank' && !!mine && detailsMissing(way, mine);
  const tells = way ?? all[0];
  const ready = !!way && !missing;
  // One in the other app beside it: both would wait for the client, who may approve
  // both, and only the last is noted on the booking. Said before the press, which
  // takes her out to that app.
  const other = asked?.way === 'bit' ? 'paybox' : 'bit';
  const cancels = !!asked && all.includes(other) && (!way || way === other);

  const copy = (key: string, text: string) => { Clipboard.setString(text); setCopied(key); };
  const visit = (address: string, what: string, opened?: () => void) => {
    setOpenFailed(false);
    // React Native's own error quotes the address, and WhatsApp's carries the client's number.
    Linking.openURL(address).then(opened).catch(() => { logError('askPay:open', new Error(`did not open: ${what}`)); setOpenFailed(true); });
  };
  const open = (which: PayWay) => {
    const address = askAddress(which);
    if (!address) return;
    if (phone) copy('phone', phone); else copy('amount', amountText(amount));
    visit(address, which);
  };
  const pick = (which: PayWay) => { setPicked(which); setSendFailed(''); open(which); };
  const back = () => { setPicked(null); setSendFailed(''); setOpenFailed(false); };

  // The client was told which way she asked: the server notes it on the booking. In
  // the background: lib/notify logs its own failure, and tries once more by itself.
  const wasAsked = (which: PayWay) => (which === 'cash' ? null : notify({ event: 'pay_asked', bookingId: id, way: which }));

  const tell = async () => {
    if (busy.current || !ready) return;
    busy.current = true;
    setSending(true); setSendFailed('');
    const text = w.askLine(way, amount);
    const key = `${id}|${text}`;
    const lineId = lineIdOf(key);
    // Once "not sent" is said, what has not been written yet is not written.
    let gaveUp = false;
    try {
      // A block between the two: nothing is written in the chat. The request stands
      // on the booking, where the client's payment sheet shows it (lib/chatBlock).
      if (blockWith(String(b?.clientUid || '')) !== 'none') {
        if (!(await wasAsked(way))?.ok) throw new Error('askPay: not noted');
        onTold(trNow('payAskNoted'));
        busy.current = false;
        setSending(false);
        return;
      }
      // `wasAsked` by the line itself, not by the answer she waits for: one that
      // was only late did reach the client.
      await within(SAVE_WAIT_MS, inTurn(id, text, () => sendChatLine({
        id: lineId, text, myUid: me.uid, myName: me.name,
        otherUid: String(b?.clientUid || ''), otherName: firstNameOf(named),
      }, () => gaveUp).then(() => { void wasAsked(way); })));
      untold.delete(key);
      onTold(w.askTold);
    } catch (err) {
      gaveUp = true;
      logError('askPay:send', err);
      setSendFailed((err as Error)?.message === 'no answer' ? 'unsure' : 'no');
    }
    busy.current = false;
    setSending(false);
  };
  const close = () => { if (!busy.current) onClose(); };

  // More time was approved while it is open, or the client marked a part as paid:
  // what was copied, and asked for in her app, is another amount. From the start.
  const [seen, setSeen] = useState(amount);
  if (amount !== seen && !sending) { setSeen(amount); back(); setCopied(''); }

  // Paid meanwhile, called off, or gone: there is nothing left to ask for here.
  const over = !(amount > 0) || jobGone(b) || !all.length;
  useEffect(() => {
    if (over && !sending) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, sending]);

  const { quiet, line, note, wayBtn, wayText, mainBtn, mainText } = payLook(C);
  const quietBtn = { alignItems: 'center' as const, justifyContent: 'center' as const, minHeight: 44, paddingVertical: 10, marginTop: 6 };
  const said = (words: string[], under?: { label: string; onPress: () => void }) => (
    <View style={note}>
      {words.map((x) => <T key={x} accessibilityLiveRegion="polite" style={line}>{x}</T>)}
      {!!under && (
        <TouchableOpacity accessibilityRole="button" disabled={sending} onPress={under.onPress} style={{ ...wayBtn(false), minHeight: 44, marginTop: 10 }}>
          <T style={{ ...wayText(false), fontSize: 15 }}>{under.label}</T>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <SettleSheet visible={visible} onBack={close} onBackdrop={close}>
      <PayHead C={C} title={w.askTitle(name)} amount={amount > 0 ? amountText(amount) : ''} done={copied === 'amount!'} copy={w.copyAmount} copied={w.copied} onCopy={() => copy('amount!', amountText(amount))} />

      {!!asked && said([w.askedAgain(asked.way, asked.amount), ...(cancels ? [w.askedCancel(asked.way)] : [])])}
      {loading && (
        <View style={{ ...note, alignItems: 'center', gap: 6 }}>
          <ActivityIndicator color={C.blue} />
          <T accessibilityLiveRegion="polite" style={{ ...line, textAlign: 'center' }}>{w.loading}</T>
        </View>
      )}

      {/* Read before the press, which takes her out to the other app. */}
      {!way && ways.some((x) => askAddress(x)) && said([w.askHow(ways.filter((x) => askAddress(x)), amount, !phone)])}

      {/* Her ways, one under the other; once one was pressed, only that one. */}
      {ways.filter((x) => !way || x === way).map((x) => {
        const on = !!way || x === ways[0];
        const opens = !!way && inApp;
        return (
          <TouchableOpacity key={x} activeOpacity={0.85} accessibilityRole="button" accessibilityState={opens ? { disabled: sending } : { expanded: !!way, disabled: sending }} disabled={sending}
            onPress={() => (!way ? pick(x) : opens ? open(x) : back())} style={wayBtn(on)}>
            <T style={wayText(on)}>{opens ? w.openApp(x) : w.way(x)}</T>
          </TouchableOpacity>
        );
      })}

      {openFailed && <View style={{ ...note, backgroundColor: '#FEF2F2' }}><T accessibilityLiveRegion="polite" style={{ ...line, color: '#991B1B' }}>{w.openFailed}</T></View>}
      {inApp && !phone && said([w.askNoPhone], { label: t.chatBtn, onPress: () => onChat(b) })}
      {/* "Copied" only while it is really what the clipboard holds; what to do in the app, always.
          Whom the request goes to, before what comes of it: read line by line, it came once the
          request had gone. With no name on the booking there is none to check. */}
      {inApp && !!way && said([
        [copied === 'phone' ? w.phoneCopied : !phone && copied.startsWith('amount') && w.amountCopied, w.askSteps(way, name, amount, !phone)].filter(Boolean).join(' '),
        ...(named ? [w.askName(named)] : []),
        w.askThen(name),
      ])}
      {inApp && !!phone && (
        <View style={{ marginTop: 12 }}>
          <CopyRow label="" value={phone} said={t.phoneLabel} done={copied === 'phone'} copy={w.copy} copied={w.copied} onCopy={() => copy('phone', phone)} />
        </View>
      )}
      {way === 'bank' && (missing ? said([w.addDetails('bank')], { label: w.addDetailsBtn, onPress: onAddDetails }) : said([w.askBank]))}

      <TouchableOpacity accessibilityRole="button" accessibilityState={{ busy: sending, disabled: !ready || sending }} disabled={!ready || sending} onPress={tell}
        style={{ ...mainBtn, marginTop: 14, opacity: ready && !sending ? 1 : 0.5 }}>
        <T style={mainText}>{sending ? '…' : tells ? w.askDone(tells) : ''}</T>
      </TouchableOpacity>
      {sendFailed && <T accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '700', color: '#B91C1C', textAlign: 'center', marginTop: 10 }}>{sendFailed === 'unsure' ? w.askUnsure : w.askFailed}</T>}
      {ready && !!phone && (
        <TouchableOpacity accessibilityRole="button" disabled={sending} onPress={() => visit(`https://wa.me/972${phone.slice(1)}?text=${encodeURIComponent(w.askLine(way, amount))}`, 'whatsapp', () => wasAsked(way))} style={quietBtn}>
          <T style={quiet}>{w.askWhatsapp}</T>
        </TouchableOpacity>
      )}
      {!!way && ways.length > 1 && (
        <TouchableOpacity accessibilityRole="button" disabled={sending} onPress={back} style={quietBtn}>
          <T style={quiet}>{w.otherWays}</T>
        </TouchableOpacity>
      )}
      {/* It opens by itself once a job is closed, and an iPhone has no back button. */}
      <TouchableOpacity accessibilityRole="button" disabled={sending} onPress={close} style={quietBtn}>
        <T style={quiet}>{w.later}</T>
      </TouchableOpacity>
    </SettleSheet>
  );
}

export default AskPaySheet;
