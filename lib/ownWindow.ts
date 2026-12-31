/**
 * An iPad's app in a window of its own: half of the screen, or one that floats (iPadOS 26).
 *
 * There the system draws its three window buttons over the top corner of the app, the one its
 * own language starts from, and the safe area does not count them: "תפריט" stood under them,
 * and a press on it opened them instead (31.12.2026). So the room at the top is given here.
 *
 * By the size of the window and not by the kind of device: a phone's window is its screen.
 */
import { Dimensions, Keyboard, Platform, useWindowDimensions, type KeyboardEvent } from 'react-native';

/** What the window buttons take under the safe area. */
export const WINDOW_BAR = 30;

function isOwn(win: { width: number; height: number }): boolean {
  if (Platform.OS !== 'ios') return false;
  // By area: when an iPad is turned, one of the two sizes hears of it before the other, or alone.
  const screen = Dimensions.get('screen');
  return win.width * win.height < screen.width * screen.height * 0.99;
}

export const useOwnWindow = (): boolean => isOwn(useWindowDimensions());

/** The room to leave at the top for the window buttons: none in full screen, on a phone or on Android. */
export const useWindowBar = (): number => (useOwnWindow() ? WINDOW_BAR : 0);

/** The system's own safe area at the top, told by the root (app/_layout): for the listener below. */
let systemTop = 0;
export const tellSystemTop = (top: number): void => { systemTop = top; };

/**
 * The keyboard, as a window that fills the screen under the status bar hears of it. In such a
 * window iPadOS counts it from the top of the screen and not of the window: every writing line
 * stood the status bar's 32 too low, its button under the keyboard (26.5, 31.12.2026). The
 * report is known by itself: it ends with the screen, as only a window that starts at the very
 * top hears, and one that does has the status bar in its safe area.
 *
 * Put right once, here, for all who listen: they are handed this same object, and this file is
 * loaded before any of them is drawn.
 */
export function keyboardInWindow({ endCoordinates: kb }: KeyboardEvent): void {
  const end = Dimensions.get('screen').height;
  if (isOwn(Dimensions.get('window')) && systemTop < 20 && kb.screenY < end && kb.screenY + kb.height >= end) kb.screenY -= 32;
}
if (Platform.OS === 'ios') for (const name of ['keyboardWillShow', 'keyboardDidShow'] as const) Keyboard.addListener(name, keyboardInWindow);
