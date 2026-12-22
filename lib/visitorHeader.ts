/**
 * The label size of the signed-out visitor's header row: four labels and the
 * logo on one line, in seven languages, with two text settings on top (the
 * app's own and the phone's).
 *
 * `need` is the screen width, in points, at which 13-point labels keep whole
 * words, and `slope` how many points of width each point of text costs. Both
 * were worked out from the labels' drawn widths (22.12.2026), with a little to
 * spare: at 13 "исполнитель?" did not fit its button on a 360-point phone.
 */
const FIT: Record<string, [need: number, slope: number]> = {
  ru: [392, 18.75],
  uk: [368, 17],
  fr: [340, 11.5],
};
const REST: [number, number] = [300, 12];

export function visitorHeaderText(lang: string, width: number, textScale: number, filterOn = false) {
  const [need, slope] = FIT[lang] ?? REST;
  // "(2)" after the filter's name takes about 20 points of the row.
  const fits = Math.floor(13 + (width - (filterOn ? 20 : 0) - need) / slope);
  const cap = Math.min(16.9, Math.max(10, fits));
  const size = Math.min(13 * textScale, cap);
  return {
    // T multiplies by textScale itself.
    fontSize: size / textScale,
    maxFontSizeMultiplier: Math.min(1.2, Math.max(1, cap / size)),
    gap: width < 350 ? 4 : 6,
  };
}
