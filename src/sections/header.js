const https = require('https');

const template = `
<div class="section header">
  <div class="header-left">
    <h1>{{title}}</h1>
    <p class="date">{{date}}</p>
  </div>
  <div class="header-weather">
    <div class="hw-location">📍 {{weather.city}}</div>
    <div class="hw-main">
      <span class="hw-icon">{{weather.icon}}</span>
      <span class="hw-temp">{{weather.temp}}°</span>
      <span class="hw-desc">{{weather.description}}</span>
    </div>
    <div class="hw-details">{{weather.humidity}}% &middot; {{weather.wind}} {{weather.units_speed}}</div>
    {{#if weather.forecast.length}}
    <div class="hw-forecast">
      {{#each weather.forecast}}
      <div class="hw-fc"><span class="hw-fc-day">{{icon}} {{day}}</span><span class="hw-fc-temp">{{hi}}°/{{lo}}°</span></div>
      {{/each}}
    </div>
    {{/if}}
  </div>
</div>`;

function fetchJSON(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString())); }
        catch (e) { reject(e); }
      });
      res.on('error', reject);
    }).on('error', reject);
  });
}

function weatherIcon(condition) {
  const c = (condition || '').toLowerCase();
  if (c.includes('thunder') || c.includes('storm')) return '⛈️';
  if (c.includes('drizzle'))  return '🌦️';
  if (c.includes('rain'))     return '🌧️';
  if (c.includes('snow'))     return '❄️';
  if (c.includes('mist') || c.includes('fog') || c.includes('haze')) return '🌫️';
  if (c.includes('clear') || c.includes('sunny'))  return '☀️';
  if (c.includes('partly') || c.includes('few') || c.includes('scattered')) return '⛅';
  if (c.includes('cloud') || c.includes('overcast')) return '☁️';
  return '🌤️';
}

async function getWeather(config) {
  const cfg = config.weather || {};
  const units = cfg.units || 'imperial';
  const units_speed = units === 'metric' ? 'km/h' : 'mph';

  if (!cfg.apiKey) {
    return {
      city: cfg.city || 'New York',
      temp: 72, description: 'Partly cloudy', humidity: 55, wind: 8, units_speed,
      icon: weatherIcon('partly cloudy'),
      forecast: [
        { day: 'Mon', hi: 75, lo: 62, icon: '☀️' },
        { day: 'Tue', hi: 70, lo: 58, icon: '☁️' },
        { day: 'Wed', hi: 68, lo: 55, icon: '🌧️' },
        { day: 'Thu', hi: 73, lo: 60, icon: '☀️' },
      ],
    };
  }

  const base = 'https://api.openweathermap.org/data/2.5';
  const params = `lat=${cfg.lat}&lon=${cfg.lon}&units=${units}&appid=${encodeURIComponent(cfg.apiKey)}`;
  const [current, forecastRaw] = await Promise.all([
    fetchJSON(`${base}/weather?${params}`),
    fetchJSON(`${base}/forecast?${params}`),
  ]);

  const forecast = [];
  const seen = new Set();
  for (const entry of forecastRaw.list || []) {
    const d = new Date(entry.dt * 1000);
    const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
    if (seen.has(dayName) || seen.size >= 4) continue;
    seen.add(dayName);
    forecast.push({ day: dayName, hi: Math.round(entry.main.temp_max), lo: Math.round(entry.main.temp_min), icon: weatherIcon(entry.weather[0].main) });
  }

  return {
    city: cfg.city || 'New York',
    temp: Math.round(current.main.temp),
    description: current.weather[0].description,
    humidity: current.main.humidity,
    wind: Math.round(current.wind.speed),
    units_speed,
    icon: weatherIcon(current.weather[0].main),
    forecast,
  };
}

async function getData(config) {
  const now = new Date();
  const date = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const weather = await getWeather(config);
  return { title: 'Daily Briefing', date, weather };
}

module.exports = { template, getData };
