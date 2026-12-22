/**
 * Gives Android's default typeface a name of our own, "am-default", which every
 * label then asks for (lib/PlainText.tsx says why: React Native measures with
 * the default typeface and draws with the TextView's, and on a phone with bold
 * text or a chosen font the two differ and words lost their end).
 *
 * Not simply 'sans-serif': React Native rounds a named system family to
 * regular or bold, so every 600 label came out thin. A typeface registered
 * here keeps all its weights, exactly as an unnamed one does.
 *
 * Runs as a mod because android/ is written anew by every prebuild. It throws
 * when it cannot find its place: a build that quietly went without it would
 * draw the labels in regular or bold only.
 */
const { withMainApplication } = require('expo/config-plugins');

const NAME = 'am-default';
const LINE = `com.facebook.react.common.assets.ReactFontManager.getInstance().addCustomFont("${NAME}", android.graphics.Typeface.DEFAULT)`;
const ANCHOR = /(override fun onCreate\(\) \{\s*\n(\s*)super\.onCreate\(\)\n)/;

module.exports = function withSystemTypeface(config) {
  return withMainApplication(config, (cfg) => {
    const { contents } = cfg.modResults;
    if (contents.includes(LINE)) return cfg;
    if (!ANCHOR.test(contents)) throw new Error('withSystemTypeface: MainApplication.onCreate was not found');
    cfg.modResults.contents = contents.replace(ANCHOR, `$1$2${LINE}\n`);
    return cfg;
  });
};
