import { useEffect, useRef, useState, type RefObject } from 'react';
import { Keyboard } from 'react-native';

type Scrollable = { scrollTo: (o: { y: number; animated?: boolean }) => void };

/**
 * A form with an address written in it, while the keyboard is up (31.12.2026).
 *
 * `show(y)`: the field at `y` goes to the top of what is left of the form, so that it and
 * what is suggested under it are both seen. The form went to the title over it: with three
 * saved addresses on a narrow phone the field itself was under the buttons. And again once
 * the keyboard has come: until then the form is as long as the window, and cannot scroll
 * that far. `up`: the keyboard is up, and the foot of the form keeps to its button.
 */
export function useFieldOnTop(form: RefObject<Scrollable | null>, open: boolean): { up: boolean; show: (y: () => number) => void } {
  const [up, setUp] = useState(false);
  const asked = useRef<{ y: () => number; till: number } | null>(null);
  const go = (y: () => number) => form.current?.scrollTo({ y: Math.max(0, y() - 8), animated: true });
  useEffect(() => {
    if (!open) return;
    let late: ReturnType<typeof setTimeout> | undefined;
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      setUp(true);
      clearTimeout(late);
      // The one that came for this field, and once the form is drawn over it: a keyboard
      // that comes for another, or only changes its height, moves nothing.
      const ask = asked.current;
      asked.current = null;
      if (ask && Date.now() < ask.till) late = setTimeout(() => go(ask.y), 100);
    });
    const gone = Keyboard.addListener('keyboardDidHide', () => { setUp(false); clearTimeout(late); });
    return () => { shown.remove(); gone.remove(); clearTimeout(late); setUp(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const show = (y: () => number) => {
    asked.current = Keyboard.isVisible() ? null : { y, till: Date.now() + 1500 };   // from another field: it is up
    setTimeout(() => go(y), 300);
  };
  return { up, show };
}
