/**
 * A window wider than a phone: an iPad, a big Android tablet, a Mac (Ofek's
 * decision 43, 25.12.2026). The layout follows the width of the window, never the
 * kind of device: an iPad turns, is split in two, and on a Mac the window is
 * dragged. Under 560 everything is as it was.
 *
 * The numbers are the website's (global.css), so both look the same on the same
 * tablet: test/wide.test.mjs reads them there.
 */
export const MID = 560;
export const WIDE = 1024;

/** The app's column: the whole window on a phone, 540 on a tablet, up to 1080. */
export const columnWidth = (w: number): number => (w < MID ? w : w < WIDE ? 540 : Math.min(w, 1080));
/** The column inside a window of its own (lib/AppWindow). */
export const windowColumn = (w: number): number => (w < MID ? w : w < WIDE ? 540 : 760);

/** Cards in a row of the home lists. */
export const cardColumns = (w: number): number => (w < WIDE ? 1 : 3);
/** The room between two cards of a row, and the list's own edge (home's s.list). */
export const CARD_GAP = 14;
export const LIST_EDGE = 10;
/** One card's width in a row: every card has it, so a last row of one stays a card and not a banner. */
export const cardWidth = (w: number): number => {
  const n = cardColumns(w);
  return Math.floor((columnWidth(w) - 2 * LIST_EDGE - (n - 1) * CARD_GAP) / n);
};

/** The home map: a fifth of the window, and no more than the website's on a wide one. */
export const mapHeight = (w: number, h: number, provider: boolean): number =>
  (w < WIDE ? h * 0.205 : provider ? Math.min(h * 0.24, 200) : Math.min(h * 0.26, 240));

// "100% and no more than", not a computed margin: a list that has its own padding keeps it.
/**
 * Reading pages: the profile, the messages, the diary, support, the admin. Under 760 it changes nothing.
 *
 * On a view inside the scroll and never on its contentContainerStyle, and so FORM_COL:
 * where the app is mirrored (English, Russian…) an iPad puts a content narrower than its
 * scroll at one side and not in the middle (31.12.2026). The margins still scroll the page.
 */
export const PAGE_COL = { width: '100%', maxWidth: 760, alignSelf: 'center' } as const;
/** Pages with a form of a few fields: sign-in, sign-up, the locks. */
export const FORM_COL = { width: '100%', maxWidth: 460, alignSelf: 'center' } as const;
export const formCol = (w: number) => (w < MID ? null : FORM_COL);
/** A small card in the middle of the screen. */
export const smallCard = (w: number) => (w < MID ? null : { width: '100%', maxWidth: 420, alignSelf: 'center' } as const);

/** A sheet from the bottom on a phone, a card in the middle from 560: where it stands… */
export const sheetHost = (w: number) => ({ justifyContent: w < MID ? 'flex-end' : 'center' } as const);
/**
 * …and its shape. Last in the sheet's styles. Each corner by its own name: a sheet
 * names its two top ones, and a corner named wins over `borderRadius`.
 */
export const sheetBox = (w: number) => (w < MID ? null : {
  width: '100%', maxWidth: 480, alignSelf: 'center',
  borderTopStartRadius: 24, borderTopEndRadius: 24, borderBottomStartRadius: 24, borderBottomEndRadius: 24,
} as const);
/** The dark part one presses to close, where it stands above the sheet and not behind it: from 560, behind. */
export const sheetAway = (w: number) => (w < MID
  ? ({ flex: 1 } as const)
  : ({ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 } as const));
