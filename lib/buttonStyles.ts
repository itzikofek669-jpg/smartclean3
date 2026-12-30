import type { ViewStyle, TextStyle } from 'react-native';

/**
 * Every button in the app comes in one of two sizes, with one shape — a
 * rounded rectangle with 12-point corners (Ofek, 30.11.2026: "כל הכפתורים
 * באותו הגודל ובאותה הצורה … ולא כל אחד גודל וצורה שונים"). Before this,
 * buttons had corners of 8, 10, 11, 12, 14, 16, 18, 20, 21, 22, 24 and 26
 * points and a dozen heights, half of the small ones circles.
 *
 *  BTN    — the main buttons of a screen, sheet or window: save, send,
 *           approve, close. 48 points high.
 *  BTN_SM — the small ones: actions inside a card or a list row, the top
 *           bar (HeaderButton), the buttons beside a chat's text field.
 *           40 points high.
 *
 * Spread one first and set the colours after it:
 *   style={{ ...BTN, backgroundColor: C.blue }}
 * The website uses the same two sizes (src/styles/global.css, --btn-h).
 */
export const BTN_RADIUS = 12;

export const BTN: ViewStyle = {
  minHeight: 48, borderRadius: BTN_RADIUS,
  paddingHorizontal: 16, paddingVertical: 10,
  alignItems: 'center', justifyContent: 'center',
};
export const BTN_TEXT: TextStyle = { fontSize: 15, fontWeight: '800' };

export const BTN_SM: ViewStyle = {
  minHeight: 40, borderRadius: BTN_RADIUS,
  paddingHorizontal: 12, paddingVertical: 6,
  alignItems: 'center', justifyContent: 'center',
};
export const BTN_SM_TEXT: TextStyle = { fontSize: 13, fontWeight: '800' };

/**
 * One amount of a form's price row, by how large the text is. The row wraps to a second
 * line when they do not all fit (large text, a narrow phone): they were made small or cut.
 * At the usual size it is one row, as it was (31.12.2026). The website's .u-prices.
 */
export const priceChipBox = (scale: number): ViewStyle =>
  ({ flexGrow: 1, flexBasis: 0, minWidth: Math.round(30 * scale + 5), maxWidth: '25%' });
