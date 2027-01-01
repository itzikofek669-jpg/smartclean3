/**
 * The width of the window as it is really laid out.
 *
 * On an iPad that is turned while an alert is closing, React Native 0.86 does not hear of the
 * turn: useWindowDimensions kept the width of the standing iPad until the next turn, and the
 * pages stood 1032 wide in a lying window (seen and measured 25.12.2026). On a smaller iPad
 * that is one narrow column in the middle of a wide screen. The root view is always laid out
 * right, so where the two differ it is the view that is believed, and every screen that asks
 * useWindowDimensions hears it.
 *
 * Under a full window (lib/AppWindow: a chat, a booking) iOS takes the root view off the screen
 * and lays it out no more, so a turn, or an iPad's app made smaller, was not heard until that
 * window closed: the window buttons stood on "חזרה" of the chat (1.1.2027). There the window on
 * top tells its size. The last one told is the one believed: what the covered root said before
 * it would also undo React Native's own word, when that one came right.
 *
 * iOS only: on Android the root view also shrinks for the keyboard, and the turn is heard.
 */
import { useEffect } from 'react';
import { AppState, Dimensions, Platform, useWindowDimensions, type LayoutChangeEvent } from 'react-native';

let real: { width: number; height: number } | null = null;

function agree(): void {
  const at = real;
  const win = Dimensions.get('window');
  // In the background iOS lays the app out both ways for its pictures; that is not a turn.
  if (!at || AppState.currentState === 'background' || Math.abs(win.width - at.width) <= 1) return;
  Dimensions.set({ window: { ...win, ...at }, screen: Dimensions.get('screen') });
}

/** The onLayout of a view that fills the whole window: the root's, or a full window's over it. */
export function tellWindow(e: LayoutChangeEvent): void {
  const { width, height } = e.nativeEvent.layout;
  if (Platform.OS !== 'ios' || !(width > 0)) return;
  real = { width, height };
  agree();
}

/** Give the answer to the root view as its onLayout. */
export function useRealWindow(): (e: LayoutChangeEvent) => void {
  const { width: said } = useWindowDimensions();
  // React Native's own word may come late, after the view was laid out, and with the old width.
  // A moment is given: when it is right, it comes just before the layout.
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const id = setTimeout(agree, 400);
    return () => clearTimeout(id);
  }, [said]);
  return tellWindow;
}
