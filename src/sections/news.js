const https = require('https');
const http = require('http');
const { getLocale, getStrings } = require('../localization');

const template = `
<div class="section news">
  <h2>📰 {{heading}}</h2>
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

function decodeEntities(value) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_match, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_match, code) => String.fromCodePoint(parseInt(code, 10)))
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&amp;/gi, '&');
}

function stripCdata(s) {
  return decodeEntities(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]+>/g, '').trim();
}

function resolveUrl(value, baseUrl) {
  if (!value) return '';
  try {
    return new URL(value, baseUrl).href;
  } catch {
    return '';
  }
}

function extractArticleImage(html, articleUrl) {
  const articleBody = html.match(/<div[^>]+class=["'][^"']*left_zw[^"']*["'][^>]*>([\s\S]*?)<div[^>]+class=["'][^"']*(?:left_bq|left_name|content_bottom)[^"']*["']/i);
  if (!articleBody) return '';
  return resolveUrl(extractAttr(articleBody[1], 'img', 'src'), articleUrl);
}

function parseRSS(xml, feedUrl) {
  const items = extractAllBlocks(xml, 'item');
  return items.map((block) => {
    const title = stripCdata(extractTag(block, 'title'));
    const rawDescription = extractTag(block, 'description');
    const descriptionHtml = decodeEntities(rawDescription.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'));
    const description = stripCdata(rawDescription);
    const link = stripCdata(extractTag(block, 'link'));
    const image =
      resolveUrl(extractAttr(block, 'media:content', 'url'), link || feedUrl) ||
      resolveUrl(extractAttr(block, 'enclosure', 'url'), link || feedUrl) ||
      resolveUrl(extractAttr(descriptionHtml, 'img', 'src'), link || feedUrl);
    return { title, description, image, link };
  });
}

/* ── AI summarisation (optional) ── */

async function summarise(text, aiCfg, locale) {
  if (!aiCfg || !aiCfg.enabled || !aiCfg.apiKey) return text.slice(0, 160);

  const body = JSON.stringify({
    model: aiCfg.model,
    messages: [
      {
        role: 'system',
        content: locale === 'zh-CN'
          ? '请用简体中文将以下新闻内容概括为一到两句简洁的话。'
          : 'Summarise the following news snippet in 1-2 concise sentences.',
      },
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
  const locale = getLocale(config);
  const feeds = cfg.feeds || [];
  const max = cfg.maxItems || 6;

  let allItems = [];
  const feedItems = [];

  // Fetch feeds in parallel
  const results = await Promise.allSettled(feeds.map((url) => fetchUrl(url)));
  for (let i = 0; i < results.length; i++) {
    if (results[i].status === 'fulfilled') {
      const parsed = parseRSS(results[i].value, feeds[i]);
      const sourceName = feeds[i].includes('nytimes') ? 'NYT'
        : feeds[i].includes('bbc') ? 'BBC'
        : feeds[i].includes('chinanews') ? '中新网'
        : feeds[i].includes('people.com.cn') ? '人民网'
        : feeds[i].includes('ithome.com') ? 'IT之家'
        : new URL(feeds[i]).hostname;
      parsed.forEach((p) => (p.source = sourceName));
      feedItems.push(parsed);
    }
  }

  const longestFeed = Math.max(0, ...feedItems.map((items) => items.length));
  for (let itemIndex = 0; itemIndex < longestFeed; itemIndex++) {
    for (const items of feedItems) {
      if (items[itemIndex]) allItems.push(items[itemIndex]);
    }
  }

  // Deduplicate by title, limit
  const seen = new Set();
  allItems = allItems.filter((it) => {
    if (seen.has(it.title)) return false;
    seen.add(it.title);
    return true;
  }).slice(0, max);

  await Promise.all(allItems.map(async (item) => {
    if (item.image || !item.link) return;
    try {
      const articleHtml = await fetchUrl(item.link);
      item.image = extractArticleImage(articleHtml, item.link);
    } catch {
      item.image = '';
    }
  }));

  // If no items fetched (e.g., offline), provide sample data
  if (allItems.length === 0) {
    allItems = sampleNews(locale);
  }

  // Summarise
  const items = await Promise.all(
    allItems.map(async (it) => ({
      title: it.title,
      summary: await summarise(it.description || it.title, cfg.ai, locale),
      image: it.image || '',
      source: it.source || '',
    })),
  );

  return { heading: getStrings(config).topStories, items };
}

function sampleNews(locale) {
  if (locale === 'zh-CN') {
    return [
      { title: '国内重点项目取得新进展', description: '多个重点项目公布最新进展，相关建设工作正在稳步推进。', image: '', source: '示例' },
      { title: '科技创新成果加速落地', description: '新一批科技成果进入应用阶段，为产业升级提供支持。', image: '', source: '示例' },
      { title: '绿色发展计划持续推进', description: '各地进一步完善节能减排措施，推动经济社会绿色转型。', image: '', source: '示例' },
      { title: '公共服务保障能力提升', description: '多项便民服务措施陆续实施，覆盖教育、医疗和交通领域。', image: '', source: '示例' },
      { title: '文化活动丰富市民生活', description: '博物馆、图书馆和社区推出多项公益文化活动。', image: '', source: '示例' },
      { title: '消费市场保持平稳增长', description: '最新数据显示，重点行业消费需求保持活跃。', image: '', source: '示例' },
    ];
  }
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
