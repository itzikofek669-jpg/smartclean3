/**
 * The colours of words that were too pale to read (Ofek, 24.12.2026, decision 8).
 * One table for both products. Each reaches 4.5:1 on every ground its words stand
 * on (test/contrast.test.mjs). `green` is also the ground of a button or a note
 * whose words are white. Icons, dots, stars, borders and switches keep their colours.
 */
export const TEXT: Record<'lightBlue' | 'midBlue' | 'green' | 'grey', string> = {
  lightBlue: '#3D6F94',
  midBlue: '#1F6BB7',
  green: '#047857',
  grey: '#475569',
};
