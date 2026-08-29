const express = require('express');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { loadSections, gatherData } = require('./sectionLoader');
const { renderPage } = require('./renderer');

const app = express();
const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf-8');
const sections = loadSections(config.sections);

/* ── GET / — Serve the dashboard as an HTML page ────── */
app.get('/', async (_req, res) => {
  try {
    const data = await gatherData(sections, config);
    const html = renderPage(sections, data, css);
    res.type('html').send(html);
  } catch (err) {
    console.error(err);
    res.status(500).send('Internal Server Error');
  }
});

/* ── GET /image — Render the page and return a JPEG ─── */
app.get('/image', async (_req, res) => {
  let browser;
  try {
    // Lazy-require puppeteer so the rest of the app works even without it
    const puppeteer = require('puppeteer');

    const data = await gatherData(sections, config);
    const html = renderPage(sections, data, css);

    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    const page = await browser.newPage();
    await page.setViewport({
      width: config.image.width,
      height: config.image.height,
      deviceScaleFactor: 1,
    });
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const format = config.image.format || 'png';
    const screenshotOpts = {
      type: format,
      clip: {
        x: 0,
        y: 0,
        width: config.image.width,
        height: config.image.height,
      },
    };
    if (format === 'jpeg') {
      screenshotOpts.quality = config.image.quality;
    }

    const screenshot = await page.screenshot(screenshotOpts);
    const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';

    res.writeHead(200, { 'Content-Type': mimeType, 'Content-Length': screenshot.length });
    res.end(screenshot);
  } catch (err) {
    console.error('Image generation failed:', err);
    res.status(500).send('Image generation failed');
  } finally {
    if (browser) await browser.close();
  }
});

/* ── GET /api/data — Raw JSON from all sections ─────── */
app.get('/api/data', async (_req, res) => {
  try {
    const data = await gatherData(sections, config);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to gather data' });
  }
});

/* ── Start ──────────────────────────────────────────── */
const PORT = config.port || 3000;
app.listen(PORT, () => {
  console.log(`EPBoard running at http://localhost:${PORT}`);
  console.log(`  Dashboard : http://localhost:${PORT}/`);
  console.log(`  JPEG image: http://localhost:${PORT}/image`);
  console.log(`  JSON API  : http://localhost:${PORT}/api/data`);
});
