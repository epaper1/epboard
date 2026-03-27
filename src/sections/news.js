const https = require('https');
const http = require('http');

const template = `
<div class="section news">
  <h2>📰 Top Stories</h2>
  <div class="news-grid">
    {{#each items}}
    <div class="news-item">
      {{#if image}}
      <img src="{{image}}" alt="" class="news-thumb" />
      {{else}}
      <div class="news-thumb placeholder"></div>
      {{/if}}
      <div class="news-body">
        <h3>{{title}}</h3>
        <p class="summary">{{summary}}</p>
        <span class="source">{{source}}</span>
      </div>
    </div>
    {{/each}}
  </div>
</div>`;

/* ── Minimal XML helpers (no external dep) ── */

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    const get = url.startsWith('https') ? https.get : http.get;
    get(url, { headers: { 'User-Agent': 'EPBoard/1.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetchUrl(res.headers.location).then(resolve, reject);
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
      res.on('error', reject);
    }).on('error', reject);
  });
}

function extractTag(xml, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = xml.match(re);
  return m ? m[1].trim() : '';
}

function extractAllBlocks(xml, tag) {
  const re = new RegExp(`<${tag}[\\s\\S]*?<\\/${tag}>`, 'gi');
  return xml.match(re) || [];
}

function extractAttr(xml, tag, attr) {
  const re = new RegExp(`<${tag}[^>]*${attr}=["']([^"']+)["']`, 'i');
  const m = xml.match(re);
  return m ? m[1] : '';
}

function stripCdata(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').trim();
}

function parseRSS(xml) {
  const items = extractAllBlocks(xml, 'item');
  return items.map((block) => {
    const title = stripCdata(extractTag(block, 'title'));
    const description = stripCdata(extractTag(block, 'description'));
    const image =
      extractAttr(block, 'media:content', 'url') ||
      extractAttr(block, 'enclosure', 'url') ||
      '';
    return { title, description, image };
  });
}

/* ── AI summarisation (optional) ── */

async function summarise(text, aiCfg) {
  if (!aiCfg || !aiCfg.enabled || !aiCfg.apiKey) return text.slice(0, 160);

  const body = JSON.stringify({
    model: aiCfg.model,
    messages: [
      { role: 'system', content: 'Summarise the following news snippet in 1-2 concise sentences.' },
      { role: 'user', content: text.slice(0, 1000) },
    ],
    max_tokens: 100,
  });

  const url = new URL(`${aiCfg.baseUrl}/chat/completions`);
  const options = {
    hostname: url.hostname,
    port: url.port || (url.protocol === 'https:' ? 443 : 80),
    path: url.pathname,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${aiCfg.apiKey}`,
      'Content-Length': Buffer.byteLength(body),
    },
  };

  return new Promise((resolve) => {
    const req = (url.protocol === 'https:' ? https : http).request(options, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try {
          const json = JSON.parse(Buffer.concat(chunks).toString());
          resolve(json.choices[0].message.content.trim());
        } catch {
          resolve(text.slice(0, 160));
        }
      });
    });
    req.on('error', () => resolve(text.slice(0, 160)));
    req.write(body);
    req.end();
  });
}

/* ── getData ── */

async function getData(config) {
  const cfg = config.news || {};
  const feeds = cfg.feeds || [];
  const max = cfg.maxItems || 6;

  let allItems = [];

  // Fetch feeds in parallel
  const results = await Promise.allSettled(feeds.map((url) => fetchUrl(url)));
  for (let i = 0; i < results.length; i++) {
    if (results[i].status === 'fulfilled') {
      const parsed = parseRSS(results[i].value);
      const sourceName = feeds[i].includes('nytimes') ? 'NYT'
        : feeds[i].includes('bbc') ? 'BBC'
        : new URL(feeds[i]).hostname;
      parsed.forEach((p) => (p.source = sourceName));
      allItems.push(...parsed);
    }
  }

  // Deduplicate by title, limit
  const seen = new Set();
  allItems = allItems.filter((it) => {
    if (seen.has(it.title)) return false;
    seen.add(it.title);
    return true;
  }).slice(0, max);

  // If no items fetched (e.g., offline), provide sample data
  if (allItems.length === 0) {
    allItems = sampleNews();
  }

  // Summarise
  const items = await Promise.all(
    allItems.map(async (it) => ({
      title: it.title,
      summary: await summarise(it.description || it.title, cfg.ai),
      image: it.image || '',
      source: it.source || '',
    })),
  );

  return { items };
}

function sampleNews() {
  return [
    { title: 'Tech Giants Report Record Earnings', description: 'Major technology companies exceeded analyst expectations this quarter with strong growth across cloud and AI divisions.', image: '', source: 'Sample' },
    { title: 'Global Climate Summit Reaches Agreement', description: 'World leaders have signed a landmark accord pledging to reduce emissions by 50% by 2035, a historic breakthrough.', image: '', source: 'Sample' },
    { title: 'Breakthrough in Quantum Computing', description: 'Researchers demonstrated a 1000-qubit processor capable of solving optimization problems previously considered intractable.', image: '', source: 'Sample' },
    { title: 'Space Agency Announces Mars Mission', description: 'The next crewed Mars mission is on track for 2028 launch, with new propulsion technology cutting travel time.', image: '', source: 'Sample' },
    { title: 'New Study Reveals Health Benefits of Walking', description: 'Just 20 minutes of brisk walking daily can reduce cardiovascular risk by 30%, according to a large-scale study.', image: '', source: 'Sample' },
    { title: 'Housing Market Shows Signs of Cooling', description: 'After years of rapid growth, housing prices are stabilizing across major metropolitan areas as interest rates hold steady.', image: '', source: 'Sample' },
  ];
}

module.exports = { template, getData };
