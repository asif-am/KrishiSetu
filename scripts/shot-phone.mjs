// True-phone screenshot: 390x844 viewport set BEFORE first load, so the
// page renders at phone width from the start (the preview tool resizes
// after load and keeps the desktop layout). Usage:
//   node scripts/shot-phone.mjs [page] [out]
//   node scripts/shot-phone.mjs community photos/chopal-390.png
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const page = process.argv[2] || 'community';
const out = process.argv[3] || `photos/${page}-390.png`;
const base = process.env.SHOT_BASE || 'http://127.0.0.1:5199';
const exe = process.env.CHROME_EXE || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

// A throwaway local farmer, created by the caller when needed. If a token
// file exists (scripts/.shot-token), use it; else load logged-out (the feed
// shell and cached posts still render, and the shell proves the layout).
const tokenFile = 'scripts/.shot-token.json';
let storage = {};
if (fs.existsSync(tokenFile)) {
  const t = JSON.parse(fs.readFileSync(tokenFile, 'utf8'));
  storage = {
    'krishisetu.server': t.server || 'http://127.0.0.1:4000/api/v1',
    farm_ai_token: t.token || '',
    farm_ai_session_active: 'true',
    farm_ai_user_profile: JSON.stringify(t.profile || {}),
  };
} else {
  storage = { 'krishisetu.server': 'http://127.0.0.1:4000/api/v1' };
}

const browser = await chromium.launch({ executablePath: exe, headless: true });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const pg = await ctx.newPage();
// Set storage before app code runs so the first render uses the right server.
await pg.addInitScript((store) => {
  for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v);
}, storage);
await pg.goto(`${base}/#/${page}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
await pg.waitForTimeout(3500);
const w = await pg.evaluate(() => document.documentElement.clientWidth);
await pg.screenshot({ path: out });
console.log(`saved ${out} clientWidth=${w}`);
await browser.close();
