import { useRef, type RefObject } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

type Scrollable = { scrollToEnd: (o?: { animated?: boolean }) => void; getNativeScrollRef?: () => unknown };

/**
 * To the last message, by the native view's own measure. A FlatList's
 * scrollToEnd goes by the heights of its rows as JS last heard of them: when
 * several grew at once it scrolled back up, and stayed there (review
 * 20.12.2026).
 */
export function toEnd(list: Scrollable | null): void {
  ((list?.getNativeScrollRef?.() as Scrollable | null | undefined) ?? list)?.scrollToEnd({ animated: true });
}

/**
 * A chat's list stays on its last message when that one grows — a translation
 * arriving, a picture loading — but not while the reader is further up reading:
 * every such growth used to throw her back to the end, and with automatic
 * translation there is one for each old message (review 20.12.2026).
 *
 * `key`: the chat and its number of messages. A new message, another chat or a
 * list just opened goes to the end, as always.
 */
export function useStickToEnd(ref: RefObject<Scrollable | null>, key: string) {
  const atEnd = useRef(true);
  const lastY = useRef(0);
  const room = useRef(0);
  const seen = useRef<{ key: string; list: Scrollable | null }>({ key: '', list: null });
  return {
    scrollEventThrottle: 16,
    // Every way of scrolling, not only a finger: a screen reader's, a mouse
    // wheel's and a tap on the status bar never reported a drag (review
    // 20.12.2026). Only a move up leaves the end — growth and the list's own
    // way down are scroll events too.
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentSize, contentOffset, layoutMeasurement } = e.nativeEvent;
      if (contentSize.height - contentOffset.y - layoutMeasurement.height < 60) atEnd.current = true;
      else if (contentOffset.y < lastY.current) atEnd.current = false;
      lastY.current = contentOffset.y;
    },
    // Further up, what she reads stays under her eyes when a message above it grows.
    maintainVisibleContentPosition: { minIndexForVisible: 0 },
    // The keyboard goes, what stood aside for it comes back above the list, and the list is
    // shorter: it stayed on the first messages (1.1.2027). As on the website.
    onLayout: (e: LayoutChangeEvent) => {
      const { height } = e.nativeEvent.layout;
      const less = height < room.current;
      room.current = height;
      if (less && atEnd.current) toEnd(ref.current);
    },
    onContentSizeChange: () => {
      if (seen.current.key !== key || seen.current.list !== ref.current) {
        seen.current = { key, list: ref.current };
        atEnd.current = true;
        lastY.current = 0;
      }
      if (atEnd.current) toEnd(ref.current);
    },
  };
}
