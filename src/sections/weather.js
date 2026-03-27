const https = require('https');

const template = `
<div class="section weather">
  <h2>🌤️ Weather — {{city}}</h2>
  <div class="weather-current">
    <div class="weather-main">
      <span class="temp">{{current.temp}}°</span>
      <span class="desc">{{current.description}}</span>
    </div>
    <div class="weather-details">
      <span>Humidity: {{current.humidity}}%</span>
      <span>Wind: {{current.wind}} {{units_speed}}</span>
    </div>
  </div>
  {{#if forecast.length}}
  <div class="weather-forecast">
    {{#each forecast}}
    <div class="forecast-day">
      <span class="day-name">{{day}}</span>
      <span class="hi-lo">{{hi}}° / {{lo}}°</span>
      <span class="desc">{{desc}}</span>
    </div>
    {{/each}}
  </div>
  {{/if}}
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

async function getData(config) {
  const cfg = config.weather || {};
  const city = cfg.city || 'New York';
  const units = cfg.units || 'imperial';
  const units_speed = units === 'metric' ? 'km/h' : 'mph';

  if (!cfg.apiKey) {
    // Return sample weather when no API key configured
    return sampleWeather(city, units_speed);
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
    forecast.push({
      day: dayName,
      hi: Math.round(entry.main.temp_max),
      lo: Math.round(entry.main.temp_min),
      desc: entry.weather[0].main,
    });
  }

  return {
    city,
    units_speed,
    current: {
      temp: Math.round(current.main.temp),
      description: current.weather[0].description,
      humidity: current.main.humidity,
      wind: Math.round(current.wind.speed),
    },
    forecast,
  };
}

function sampleWeather(city, units_speed) {
  return {
    city,
    units_speed,
    current: {
      temp: 72,
      description: 'Partly cloudy',
      humidity: 55,
      wind: 8,
    },
    forecast: [
      { day: 'Mon', hi: 75, lo: 62, desc: 'Sunny' },
      { day: 'Tue', hi: 70, lo: 58, desc: 'Cloudy' },
      { day: 'Wed', hi: 68, lo: 55, desc: 'Rain' },
      { day: 'Thu', hi: 73, lo: 60, desc: 'Sunny' },
    ],
  };
}

module.exports = { template, getData };
