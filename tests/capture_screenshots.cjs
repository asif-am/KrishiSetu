const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

async function capture() {
  const folder = process.argv[2] || 'screenshots/audit_after';
  const outDir = path.resolve(folder);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  // 1. Register a realistic test farmer on the backend API
  const phone = '98' + Math.floor(10000000 + Math.random() * 90000000);
  console.log('Registering test farmer on API with phone:', phone);
  
  const regRes = await fetch('http://localhost:4000/api/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone,
      pin: '1234',
      name: 'Ramesh Singh',
      village: 'Kalyanpur',
      district: 'meerut',
      state: 'uttar pradesh',
      landAreaAcres: 4.5,
      primaryCrop: 'Wheat',
      soilType: 'Alluvial Soil',
      irrigationSource: 'Tube Well'
    })
  });
  
  const authData = await regRes.json();
  console.log('Registered farmer ID:', authData.userId, 'Farm ID:', authData.initialFarm?.id);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 }
  });

  // Inject session cookie
  await context.addCookies([
    {
      name: 'farm_ai_session',
      value: authData.token,
      domain: 'localhost',
      path: '/'
    }
  ]);

  // Inject localStorage prior to page load
  await context.addInitScript((data) => {
    localStorage.setItem('farm_ai_session_active', 'true');
    localStorage.setItem('farm_ai_token', data.token);
    localStorage.setItem('farm_ai_user_profile', JSON.stringify(data.profile));
    if (data.initialFarm?.id) {
      localStorage.setItem('selected_farm_id', data.initialFarm.id);
    }
    localStorage.setItem('farm_ai_language', 'en');
  }, authData);

  const page = await context.newPage();

  // Load Dashboard
  console.log('Navigating to Dashboard...');
  await page.goto('http://localhost:5173/#/dashboard', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  const views = [
    { name: '01_dashboard', hash: '#/dashboard' },
    { name: '02_my_farms', hash: '#/farm' },
    { name: '03_crops', hash: '#/crops' },
    { name: '04_assistant', hash: '#/assistant' },
    { name: '05_kisan_choupal', hash: '#/community' },
    { name: '06_shc_soil', hash: '#/soil' },
    { name: '07_fertilizer', hash: '#/fertilizer' },
    { name: '08_weather', hash: '#/weather' },
    { name: '09_market', hash: '#/market' },
    { name: '10_alerts', hash: '#/alerts' },
    { name: '11_settings', hash: '#/settings' }
  ];

  for (const v of views) {
    console.log('Capturing view:', v.name, v.hash);
    await page.goto('http://localhost:5173/' + v.hash, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(outDir, v.name + '.png'), fullPage: false });
  }

  console.log('Successfully captured all views to:', outDir);
  await browser.close();
}

capture().catch(err => {
  console.error('Error during capture:', err);
  process.exit(1);
});
