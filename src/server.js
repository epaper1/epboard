const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');
const { loadSections, gatherData } = require('./sectionLoader');
const { renderPage } = require('./renderer');

const app = express();
const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf-8');
const configPath = require.resolve('../config');
const newsImageSources = new Map();
const imageCache = new Map();
const pendingImages = new Map();

function loadConfig() {
  delete require.cache[configPath];
  return require(configPath);
}

function loadRequestContext() {
  const config = loadConfig();
  const sections = loadSections(config.sections || []);
  return { config, sections };
}

function registerNewsImages(data, origin = '') {
  for (const item of data.news?.items || []) {
    if (!item.image) continue;
    const token = crypto.createHash('sha256').update(item.image).digest('hex').slice(0, 24);
    if (!newsImageSources.has(token) && newsImageSources.size >= 200) {
      newsImageSources.delete(newsImageSources.keys().next().value);
    }
    newsImageSources.set(token, item.image);
    item.image = `${origin}/api/news-image/${token}`;
  }
  return data;
}

function relayImage(url, res, redirectsLeft = 3) {
  const parsedUrl = new URL(url);
  const client = parsedUrl.protocol === 'https:' ? https : http;
  const referer = parsedUrl.hostname.endsWith('ithome.com')
    ? 'https://www.ithome.com/'
    : `${parsedUrl.origin}/`;
  client.get(parsedUrl, { headers: { 'User-Agent': 'EPBoard/1.0', Referer: referer } }, (upstream) => {
    if (upstream.statusCode >= 300 && upstream.statusCode < 400 && upstream.headers.location && redirectsLeft > 0) {
      upstream.resume();
      relayImage(new URL(upstream.headers.location, parsedUrl).href, res, redirectsLeft - 1);
      return;
    }
    const contentType = upstream.headers['content-type'] || '';
    if (upstream.statusCode !== 200 || !contentType.startsWith('image/')) {
      upstream.resume();
      res.status(502).send('Image unavailable');
      return;
    }
    res.set('Cache-Control', 'public, max-age=3600');
    res.type(contentType);
    upstream.pipe(res);
  }).on('error', () => {
    if (!res.headersSent) res.status(502).send('Image unavailable');
  });
}

function getImageCacheKey(config) {
  return crypto.createHash('sha256').update(JSON.stringify(config)).digest('hex');
}

async function generateImage(config, sections, origin) {
  const puppeteer = require('puppeteer');
  let browser;
  try {
    const data = registerNewsImages(await gatherData(sections, config), origin);
    const html = renderPage(sections, data, css, config);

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
    if (format === 'jpeg') screenshotOpts.quality = config.image.quality;

    const screenshot = await page.screenshot(screenshotOpts);
    return {
      screenshot: Buffer.from(screenshot),
      mimeType: format === 'png' ? 'image/png' : 'image/jpeg',
    };
  } finally {
    if (browser) await browser.close();
  }
}

/* ── GET / — Serve the dashboard as an HTML page ────── */
app.get('/', async (_req, res) => {
  try {
    const { config, sections } = loadRequestContext();
    const data = registerNewsImages(await gatherData(sections, config));
    const html = renderPage(sections, data, css, config);
    res.type('html').send(html);
  } catch (err) {
    console.error(err);
    res.status(500).send('Internal Server Error');
  }
});

/* ── GET /image — Render the page and return a JPEG ─── */
app.get('/image', async (req, res) => {
  try {
    const { config, sections } = loadRequestContext();
    const cacheMinutes = Math.max(0, Number(config.image.cacheMinutes) || 0);
    const cacheTtlMs = cacheMinutes * 60 * 1000;
    const cacheKey = getImageCacheKey(config);
    const cached = imageCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.set('X-Image-Cache', 'HIT');
      res.set('Cache-Control', `public, max-age=${Math.floor(cacheTtlMs / 1000)}`);
      res.type(cached.mimeType).send(cached.screenshot);
      return;
    }

    imageCache.delete(cacheKey);
    const origin = `${req.protocol}://${req.get('host')}`;
    let renderPromise = pendingImages.get(cacheKey);
    const cacheStatus = renderPromise ? 'COALESCED' : 'MISS';
    if (!renderPromise) {
      renderPromise = generateImage(config, sections, origin);
      pendingImages.set(cacheKey, renderPromise);
    }
    const result = await renderPromise;
    pendingImages.delete(cacheKey);
    if (cacheTtlMs > 0) {
      imageCache.clear();
      imageCache.set(cacheKey, { ...result, expiresAt: Date.now() + cacheTtlMs });
    }

    res.set('X-Image-Cache', cacheStatus);
    res.set('Cache-Control', `public, max-age=${Math.floor(cacheTtlMs / 1000)}`);
    res.type(result.mimeType).send(result.screenshot);
  } catch (err) {
    pendingImages.clear();
    console.error('Image generation failed:', err);
    res.status(500).send('Image generation failed');
  }
});

app.get('/api/news-image/:token', (req, res) => {
  const source = newsImageSources.get(req.params.token);
  if (!source) {
    res.status(404).send('Image not found');
    return;
  }
  relayImage(source, res);
});

/* ── GET /api/data — Raw JSON from all sections ─────── */
app.get('/api/data', async (_req, res) => {
  try {
    const { config, sections } = loadRequestContext();
    const data = await gatherData(sections, config);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to gather data' });
  }
});

/* ── Start ──────────────────────────────────────────── */
const PORT = loadConfig().port || 3000;
app.listen(PORT, () => {
  console.log(`EPBoard running at http://localhost:${PORT}`);
  console.log(`  Dashboard : http://localhost:${PORT}/`);
  console.log(`  JPEG image: http://localhost:${PORT}/image`);
  console.log(`  JSON API  : http://localhost:${PORT}/api/data`);
});
