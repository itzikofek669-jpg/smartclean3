import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, TouchableOpacity, View } from 'react-native';
import { auth } from './firebase';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { BTN, BTN_SM, BTN_TEXT } from './buttonStyles';
import { blockedByMe, blockWith, pairId } from './chatBlock';
import { readChatName } from './chatNames';
import HeaderButton from './HeaderButton';
import { logError } from './logError';
import { setBlocked } from './pairBlock';
import { ReportSheet } from './ReportSheet';
import { SAVE_WAIT_MS } from './statusChange';
import { trNow } from './trNow';
import { useBlocked } from './useBlocked';
import { useBlocks } from './useBlocks';
import { within } from './within';

/**
 * Block and report, in a chat (24.12.2026). The website's twin is
 * components/ChatSafety. `onSaid`: the short word once it is done ("the block was
 * saved"), for the screen's own toast.
 * An account the management blocked (lib/useBlocked) can still report; to block or
 * to unblock the rules refuse it, so neither is offered.
 */
type Said = (msg: string) => void;
const save = (other: string, on: boolean) => within(SAVE_WAIT_MS, setBlocked(auth.currentUser?.uid || '', other, on));
/** A demo provider has no account: her card's id is a small number, or "bot_…". */
const isDemo = (uid: string) => /^(\d{1,2}$|bot[-_])/.test(uid);

type Step = 'menu' | 'ask' | 'busy' | 'blockFailed' | 'unblockFailed';

function MoreSheet({ otherUid, name, onClose, onSaid }: { otherUid: string; name: string; onClose: () => void; onSaid: Said }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const { t: tBase } = useLanguage();
  const t = tBase as any;
  const C = useAppColors();
  const blocks = useBlocks();
  const [step, setStep] = useState<Step>('menu');
  const [reporting, setReporting] = useState(false);
  const mine = blockWith(otherUid, blocks) === 'mine';
  const stopped = useBlocked();
  const busy = step === 'busy';
  // Not closed while it is being saved: the answer belongs on this window.
  const close = () => { if (!busy) onClose(); };

  const put = async (on: boolean) => {
    setStep('busy');
    try {
      await save(otherUid, on);
      onSaid(on ? t.chatBlockSaved : t.chatUnblocked);
      onClose();
    } catch (err) {
      logError('chatSafety:setBlocked', err);
      setStep(on ? 'blockFailed' : 'unblockFailed');
    }
  };

  const asks = step === 'ask' || step === 'blockFailed' || (busy && !mine);
  const failed = step === 'blockFailed' ? t.chatBlockFailed : step === 'unblockFailed' ? t.chatUnblockFailed : '';
  const button = (label: string, onPress: () => void, look: 'red' | 'line' | 'plain') => (
    <TouchableOpacity accessibilityRole="button" onPress={onPress} disabled={busy} style={{ ...BTN, backgroundColor: look === 'red' ? '#EF4444' : 'transparent', borderWidth: look === 'line' ? 1.5 : 0, borderColor: C.blueBorder }}>
      <T style={{ ...BTN_TEXT, textAlign: 'center', color: look === 'red' ? C.white : look === 'line' ? C.blue : C.textSub }}>{label}</T>
    </TouchableOpacity>
  );
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        {/* The report is a window inside this one: an iPhone refuses a second one beside it. */}
        {reporting ? (
          <ReportSheet about={{ type: 'chat', target: name, targetUid: otherUid, chatId: pairId(auth.currentUser?.uid || '', otherUid) }} onClose={onClose}
            onBlock={mine || stopped ? undefined : () => { setReporting(false); setStep('ask'); }} />
        ) : (
          <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 420, maxHeight: '92%', backgroundColor: C.white, borderRadius: 16, overflow: 'hidden' }}>
            <ScrollView contentContainerStyle={{ padding: 18, gap: 10 }}>
              <T accessibilityRole="header" style={{ fontSize: 16, fontWeight: '900', color: C.textDark, textAlign: 'center', marginBottom: 6 }}>{name}</T>
              {asks && <T style={{ fontSize: 15, color: C.textDark, lineHeight: 23, marginBottom: 4 }}>{trNow('chatBlockAsk', { name })}</T>}
              {!asks && button(t.repLink, () => setReporting(true), 'line')}
              {!!failed && <T accessibilityLiveRegion="assertive" style={{ fontSize: 13, fontWeight: '700', color: '#B91C1C', textAlign: 'center' }}>{failed}</T>}
              {asks
                ? button(busy ? '...' : t.chatBlock, () => { void put(true); }, 'red')
                : !stopped && button(busy ? '...' : mine ? t.chatUnblock : t.chatBlock, () => { if (mine) void put(false); else setStep('ask'); }, 'line')}
              {button(t.cancel, close, 'plain')}
            </ScrollView>
          </View>
        )}
      </View>
    </Modal>
  );
}

/** "More", in the chat's header, opposite "back": report, and block. */
export function ChatMore({ otherUid, name, onSaid }: { otherUid: string; name: string; onSaid: Said }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const [open, setOpen] = useState(false);
  // Nobody to report or to block yet: the room it takes stays, so the title does not move.
  if (!auth.currentUser || !otherUid || isDemo(otherUid)) return <View style={{ width: 72 }} />;
  return (
    <>
      <HeaderButton label={trNow('chatMore')} onPress={() => setOpen(true)} />
      {open && <MoreSheet otherUid={otherUid} name={name} onClose={() => setOpen(false)} onSaid={onSaid} />}
    </>
  );
}

/** "Unblock", with its own "..." and its own failure under it. Nothing is asked first. */
function Unblock({ otherUid, onSaid }: { otherUid: string; onSaid?: Said }) {
  const { t: tBase } = useLanguage();
  const t = tBase as any;
  const C = useAppColors();
  const [state, setState] = useState<'' | 'busy' | 'failed'>('');
  const lift = async () => {
    if (state === 'busy') return;
    setState('busy');
    try {
      await save(otherUid, false);
      onSaid?.(t.chatUnblocked);
    } catch (err) {
      logError('chatSafety:unblock', err);
      setState('failed');
    }
  };
  return (
    <View style={{ gap: 6, alignItems: 'center' }}>
      <TouchableOpacity accessibilityRole="button" onPress={() => { void lift(); }} disabled={state === 'busy'} style={{ ...BTN_SM, paddingHorizontal: 16, borderWidth: 1.5, borderColor: C.blue }}>
        <T style={{ fontSize: 13, fontWeight: '800', color: C.blue, textAlign: 'center' }}>{state === 'busy' ? '...' : t.chatUnblock}</T>
      </TouchableOpacity>
      {state === 'failed' && <T accessibilityLiveRegion="assertive" style={{ fontSize: 13, fontWeight: '700', color: '#B91C1C', textAlign: 'center' }}>{t.chatUnblockFailed}</T>}
    </View>
  );
}

/** Is this chat blocked? Every chat window asks it, and draws ChatBlockedLine in place of its writing line. */
export function useChatBlock(otherUid: string) {
  return blockWith(otherUid, useBlocks());
}

/** In place of the writing line, once either of the two has blocked the other. Who did is told only to whoever can lift it. */
export function ChatBlockedLine({ otherUid, mine, onSaid }: { otherUid: string; mine: boolean; onSaid?: Said }) {
  const { t } = useLanguage();
  const C = useAppColors();
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: C.white, borderTopWidth: 1, borderColor: C.blueBorder, paddingHorizontal: 16, paddingVertical: 12, gap: 8, alignItems: 'center' }}>
      <T style={{ fontSize: 14, fontWeight: '700', color: C.textDark, textAlign: 'center', lineHeight: 20 }}>{mine ? (t as any).chatBlockedMine : (t as any).chatBlockedOther}</T>
      {mine && <Unblock otherUid={otherUid} onSaid={onSaid} />}
    </View>
  );
}

/** Under the conversations: whom this reader blocked, a hidden conversation too. Nothing when there is nobody. */
export function BlockedList({ onSaid }: { onSaid: Said }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const C = useAppColors();
  const people = blockedByMe(useBlocks());
  const stopped = useBlocked();
  const [open, setOpen] = useState(false);
  if (stopped || !people.length) return null;
  return (
    <View style={{ marginTop: 8, gap: 8, alignSelf: 'stretch' }}>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }} onPress={() => setOpen(!open)} style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
        <T style={{ fontSize: 13, fontWeight: '700', color: C.textSub, textDecorationLine: 'underline' }}>{trNow('chatBlockedList', { n: people.length })}</T>
      </TouchableOpacity>
      {open && people.map((p) => <BlockedPerson key={p.otherUid} {...p} onSaid={onSaid} />)}
    </View>
  );
}

/** The name is read only once the list is open. */
function BlockedPerson({ otherUid, stored, onSaid }: { otherUid: string; stored: string; onSaid: Said }) {
  const { t } = useLanguage();
  const C = useAppColors();
  const [name, setName] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    void readChatName(otherUid, stored).then((n) => { if (on) setName(n); });
    return () => { on = false; };
  }, [otherUid, stored]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: C.white, borderRadius: 14, borderWidth: 1, borderColor: C.blueBorder, padding: 12 }}>
      <T style={{ flex: 1, fontSize: 15, fontWeight: '700', color: C.textDark }}>{name === undefined ? ' ' : name || (t as any).defaultUserName || 'משתמש'}</T>
      <Unblock otherUid={otherUid} onSaid={onSaid} />
    </View>
  );
}
