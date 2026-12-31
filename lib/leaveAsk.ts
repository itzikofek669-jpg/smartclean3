import { useRef } from 'react';
import { Alert } from 'react-native';
import { trNow } from './trNow';

/**
 * "Leave without saving?" on the three order forms (31.12.2026): one drag down, or Back,
 * closed them with everything he had filled in, and nothing was said.
 *
 * Asked only when he changed something himself. What a form opens on, and what comes into
 * it late, is no change of his: `by` goes around the handlers of its controls, and the first
 * one he uses keeps the form as it stood before it. Put back as it was, it is no change.
 *
 * `opening`: which opening of the form this is; '' while it is not on the screen.
 * `form`: all that is in it, as a line to compare. The website's is src/lib/leaveAsk.ts.
 */
export function useLeaveAsk(opening: string, form: () => string) {
  const at = useRef({ opening, form, before: null as string | null });
  if (at.current.opening !== opening) at.current.before = null;
  at.current.opening = opening;
  at.current.form = form;
  return {
    by: <A extends unknown[]>(press: (...a: A) => void) => (...a: A) => { at.current.before ??= at.current.form(); press(...a); },
    leave: (close: () => void) => {
      if (at.current.before === null || at.current.before === at.current.form()) { close(); return; }
      Alert.alert(trNow('leaveAsk'), '', [
        { text: trNow('stayBtn'), style: 'cancel' },
        { text: trNow('leaveBtn'), style: 'destructive', onPress: close },
      ]);
    },
  };
}
