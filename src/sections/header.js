const https = require('https');
const { getLocale, getStrings, getOpenWeatherLocale } = require('../localization');
const { fetchOpenMeteoWeather } = require('../weatherProvider');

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
  if (c.includes('thunder') || c.includes('storm') || c.includes('雷')) return '⛈️';
  if (c.includes('drizzle') || c.includes('毛毛雨')) return '🌦️';
  if (c.includes('rain') || c.includes('雨')) return '🌧️';
  if (c.includes('snow') || c.includes('雪')) return '❄️';
  if (c.includes('mist') || c.includes('fog') || c.includes('haze') || c.includes('雾') || c.includes('霾')) return '🌫️';
  if (c.includes('clear') || c.includes('sunny') || c.includes('晴')) return '☀️';
  if (c.includes('partly') || c.includes('few') || c.includes('scattered') || c.includes('少云')) return '⛅';
  if (c.includes('cloud') || c.includes('overcast') || c.includes('云') || c.includes('阴')) return '☁️';
  return '🌤️';
}

async function getWeather(config) {
  const cfg = config.weather || {};
  const locale = getLocale(config);
  const isChinese = locale === 'zh-CN';
  const units = cfg.units || 'imperial';
  const units_speed = units === 'metric' ? 'km/h' : 'mph';

  if (!cfg.apiKey) {
    try {
      return await fetchOpenMeteoWeather(config);
    } catch (error) {
      console.warn(`Open-Meteo weather failed: ${error.message}`);
    }
    return {
      city: cfg.city || (isChinese ? '北京' : 'New York'),
      temp: units === 'metric' ? 22 : 72,
      description: isChinese ? '局部多云' : 'Partly cloudy', humidity: 55, wind: 8, units_speed,
      icon: weatherIcon('partly cloudy'),
      forecast: [
        { day: isChinese ? '周一' : 'Mon', hi: units === 'metric' ? 24 : 75, lo: units === 'metric' ? 17 : 62, icon: '☀️' },
        { day: isChinese ? '周二' : 'Tue', hi: units === 'metric' ? 21 : 70, lo: units === 'metric' ? 14 : 58, icon: '☁️' },
        { day: isChinese ? '周三' : 'Wed', hi: units === 'metric' ? 20 : 68, lo: units === 'metric' ? 13 : 55, icon: '🌧️' },
        { day: isChinese ? '周四' : 'Thu', hi: units === 'metric' ? 23 : 73, lo: units === 'metric' ? 16 : 60, icon: '☀️' },
      ],
    };
  }

  const base = 'https://api.openweathermap.org/data/2.5';
  const params = `lat=${cfg.lat}&lon=${cfg.lon}&units=${units}&lang=${getOpenWeatherLocale(config)}&appid=${encodeURIComponent(cfg.apiKey)}`;
  const [current, forecastRaw] = await Promise.all([
    fetchJSON(`${base}/weather?${params}`),
    fetchJSON(`${base}/forecast?${params}`),
  ]);

  const forecast = [];
  const seen = new Set();
  for (const entry of forecastRaw.list || []) {
    const d = new Date(entry.dt * 1000);
    const dayName = d.toLocaleDateString(locale, { weekday: 'short' });
    if (seen.has(dayName) || seen.size >= 4) continue;
    seen.add(dayName);
    forecast.push({ day: dayName, hi: Math.round(entry.main.temp_max), lo: Math.round(entry.main.temp_min), icon: weatherIcon(entry.weather[0].main) });
  }

  return {
    city: cfg.city || (isChinese ? '北京' : 'New York'),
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
  const locale = getLocale(config);
  const date = now.toLocaleDateString(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const weather = await getWeather(config);
  return { title: getStrings(config).title, date, weather };
}

module.exports = { template, getData };
