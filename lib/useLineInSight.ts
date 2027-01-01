import { useEffect, useRef, type RefObject } from 'react';
import { Keyboard, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from 'react-native';

/**
 * The window after booking, waiting and then confirmed (1.1.2027). The chat's line is the
 * last thing in it, and stays in sight for whoever stands at it: as the keyboard comes up,
 * and as answers and photos make the chat taller. With the keyboard down it slid half behind
 * the button under it. Whoever went further up to read is left there: the first answers
 * pulled him back down. As in a chat's own list (lib/useStickToEnd).
 *
 * `win`: which window is up. The confirmed one is drawn in the place of the one that waited
 * and kept its scroll, so its headline was cut: it opens at its top, with the keyboard away,
 * and what he typed is still in the line. `loaded`: the chat was read. What fills the window
 * as it opens moves nothing.
 */
export function useLineInSight(ref: RefObject<ScrollView | null>, win: '' | 'wait' | 'done', keysUp: boolean, loaded: boolean) {
  const at = useRef({ y: 0, room: 0, tall: 0, inset: 0, end: false, live: false });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    clearTimeout(timer.current);
    Object.assign(at.current, { y: 0, end: false });
    if (win !== 'done') return;
    // In this order: as it goes, the keyboard puts the scroll back where it was.
    Keyboard.dismiss();
    ref.current?.scrollTo({ y: 0, animated: false });
  }, [win, ref]);
  useEffect(() => {
    if (!win || !loaded) return;
    const a = at.current;
    const id = setTimeout(() => { a.live = true; }, 300);
    return () => { clearTimeout(id); a.live = false; };
  }, [win, loaded]);
  useEffect(() => {
    if (!keysUp) return;
    timer.current = setTimeout(() => { at.current.end = true; ref.current?.scrollToEnd({ animated: true }); }, 120);
    return () => clearTimeout(timer.current);
  }, [keysUp, ref]);
  return {
    scrollEventThrottle: 16,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentSize, contentOffset, contentInset, layoutMeasurement } = e.nativeEvent;
      const a = at.current;
      // The iPhone's keyboard stands on the scroll, and its height is the inset.
      a.inset = contentInset?.bottom ?? 0;
      if (contentSize.height + a.inset - contentOffset.y - layoutMeasurement.height < 60) a.end = true;
      else if (contentOffset.y < a.y) a.end = false;
      a.y = contentOffset.y;
    },
    onLayout: (e: LayoutChangeEvent) => { at.current.room = e.nativeEvent.layout.height; },
    onContentSizeChange: (_w: number, tall: number) => {
      const a = at.current;
      // At the end, or all of it was on screen.
      const stood = a.end || (a.tall > 0 && a.tall + (keysUp ? a.inset : 0) <= a.room + 1);
      const grew = tall > a.tall;
      a.tall = tall;
      if (a.live && grew && stood) ref.current?.scrollToEnd({ animated: true });
    },
  };
}
