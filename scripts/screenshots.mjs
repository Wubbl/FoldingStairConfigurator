// Regenerates the README screenshots from dist/index.html with a locally installed Chrome/Edge.
// Usage: npm run build && npm run screenshots   (set CHROME=/path/to/chrome if it is not found)
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const candidates = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];
const executablePath = candidates.find(p => p && existsSync(p));
if (!executablePath) throw new Error('No Chrome found, set CHROME=/path/to/chrome');

mkdirSync('docs', { recursive: true });
const browser = await puppeteer.launch({ executablePath, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1 });
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
await page.goto(pathToFileURL('dist/index.html').href);
await page.evaluate(() => { localStorage.clear(); });
await page.reload();
await page.click('[data-lang="en"]');

const fold = th => page.evaluate(v => { const r = document.getElementById('theta'); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); }, th);
const shot = async (sel, file) => { await new Promise(r => setTimeout(r, 300)); await (await page.$(sel)).screenshot({ path: `docs/${file}` }); console.log('docs/' + file); };

for (const type of ['straight', 'saw', 'axle']) {
  await page.click(`[data-type="${type}"]`);
  await fold(0); await shot('.viewer', `${type}-open.png`);
  await fold(90); await shot('.viewer', `${type}-folded.png`);
}
await page.click('[data-type="straight"]'); await fold(40);
await page.screenshot({ path: 'docs/overview.png' }); console.log('docs/overview.png');
await shot('.plans', 'drawings.png');
await page.click('[data-type="saw"]'); await fold(0);
await shot('#cuts .card', 'cutlist.png');
await browser.close();
