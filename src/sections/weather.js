const https = require('https');
const { getLocale, getStrings, getOpenWeatherLocale } = require('../localization');
const { fetchOpenMeteoWeather } = require('../weatherProvider');

const template = `
<div class="section weather">
  <h2>🌤️ {{labels.weather}} — {{city}}</h2>
  <div class="weather-current">
    <div class="weather-main">
      <span class="temp">{{current.temp}}°</span>
      <span class="desc">{{current.description}}</span>
    </div>
    <div class="weather-details">
      <span>{{labels.humidity}}: {{current.humidity}}%</span>
      <span>{{labels.wind}}: {{current.wind}} {{units_speed}}</span>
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
  const locale = getLocale(config);
  const isChinese = locale === 'zh-CN';
  const city = cfg.city || (isChinese ? '北京' : 'New York');
  const units = cfg.units || 'imperial';
  const units_speed = units === 'metric' ? 'km/h' : 'mph';
  const labels = getStrings(config);

  if (!cfg.apiKey) {
    try {
      const weather = await fetchOpenMeteoWeather(config);
      return {
        city: weather.city,
        labels,
        units_speed: weather.units_speed,
        current: {
          temp: weather.temp,
          description: weather.description,
          humidity: weather.humidity,
          wind: weather.wind,
        },
        forecast: weather.forecast.map((day) => ({
          day: day.day,
          hi: day.hi,
          lo: day.lo,
          desc: day.description,
        })),
      };
    } catch (error) {
      console.warn(`Open-Meteo weather failed: ${error.message}`);
    }
    return sampleWeather(city, units_speed, units, locale, labels);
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
    forecast.push({
      day: dayName,
      hi: Math.round(entry.main.temp_max),
      lo: Math.round(entry.main.temp_min),
      desc: entry.weather[0].main,
    });
  }

  return {
    city,
    labels,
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

function sampleWeather(city, units_speed, units, locale, labels) {
  const isChinese = locale === 'zh-CN';
  const metric = units === 'metric';
  return {
    city,
    labels,
    units_speed,
    current: {
      temp: metric ? 22 : 72,
      description: isChinese ? '局部多云' : 'Partly cloudy',
      humidity: 55,
      wind: 8,
    },
    forecast: [
      { day: isChinese ? '周一' : 'Mon', hi: metric ? 24 : 75, lo: metric ? 17 : 62, desc: isChinese ? '晴' : 'Sunny' },
      { day: isChinese ? '周二' : 'Tue', hi: metric ? 21 : 70, lo: metric ? 14 : 58, desc: isChinese ? '多云' : 'Cloudy' },
      { day: isChinese ? '周三' : 'Wed', hi: metric ? 20 : 68, lo: metric ? 13 : 55, desc: isChinese ? '有雨' : 'Rain' },
      { day: isChinese ? '周四' : 'Thu', hi: metric ? 23 : 73, lo: metric ? 16 : 60, desc: isChinese ? '晴' : 'Sunny' },
    ],
  };
}

module.exports = { template, getData };
