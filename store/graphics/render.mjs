// Renders the Play feature graphic and the 512 icon into this folder.
//   cd ~/Projects/smartclean3/store/graphics && NODE_PATH=~/Projects/A-M-Clean/node_modules node render.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(path.join(process.env.HOME, 'Projects/A-M-Clean/package.json'));
const puppeteer = require('puppeteer');
const here = path.dirname(fileURLToPath(import.meta.url));
const browser = await puppeteer.launch();
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 500, deviceScaleFactor: 1 });
await page.goto('file://' + path.join(here, 'feature-graphic.html'), { waitUntil: 'networkidle0' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.join(here, 'play-feature-graphic-1024x500.png'), omitBackground: false });
await browser.close();
console.log('feature graphic done');
