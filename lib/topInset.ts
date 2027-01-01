import { Platform, StatusBar } from 'react-native';

/**
 * The room the phone's own bar (clock, battery) takes at the top of a screen.
 *
 * On Android it was StatusBar.currentHeight alone, which React Native reads once,
 * when the app's code is loaded, from the screen that is open: with none open yet
 * (the code woken by an alert, the app opened afterwards) it is 0 for as long as
 * the app lives, and the clock stood on "חזרה" (24.12.2026). The inset is measured
 * from the window itself; it is 0 where the window does not go under the bar, and
 * there the constant is right.
 *
 * Only there, and not the larger of the two: a tablet with a camera hole has a
 * taller bar standing than lying, and one on which the app was opened standing kept
 * that room above its header when it was turned, for as long as the app lived (1.1.2027).
 */
export function topInset(insets: { top: number }): number {
  return Platform.OS === 'android' ? insets.top || StatusBar.currentHeight || 0 : insets.top;
}
