const https = require('https');
const { getLocale } = require('./localization');

function fetchJSON(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(`Weather request failed with status ${res.statusCode}`));
          return;
        }
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString()));
        } catch (error) {
          reject(error);
        }
      });
      res.on('error', reject);
    }).on('error', reject);
  });
}

function weatherDetails(code, locale) {
  const isChinese = locale === 'zh-CN';
  if (code === 0) return { description: isChinese ? '晴' : 'Clear', icon: '☀️' };
  if (code <= 2) return { description: isChinese ? '局部多云' : 'Partly cloudy', icon: '⛅' };
  if (code === 3) return { description: isChinese ? '阴' : 'Overcast', icon: '☁️' };
  if (code === 45 || code === 48) return { description: isChinese ? '有雾' : 'Fog', icon: '🌫️' };
  if (code >= 51 && code <= 57) return { description: isChinese ? '毛毛雨' : 'Drizzle', icon: '🌦️' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { description: isChinese ? '有雨' : 'Rain', icon: '🌧️' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { description: isChinese ? '有雪' : 'Snow', icon: '❄️' };
  if (code >= 95) return { description: isChinese ? '雷雨' : 'Thunderstorm', icon: '⛈️' };
  return { description: isChinese ? '天气多变' : 'Variable', icon: '🌤️' };
}

async function fetchOpenMeteoWeather(config) {
  const cfg = config.weather || {};
  const locale = getLocale(config);
  const isChinese = locale === 'zh-CN';
  const units = cfg.units || 'imperial';
  const metric = units === 'metric';
  const params = new URLSearchParams({
    latitude: cfg.lat ?? (isChinese ? 39.9042 : 40.7128),
    longitude: cfg.lon ?? (isChinese ? 116.4074 : -74.0060),
    current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    temperature_unit: metric ? 'celsius' : 'fahrenheit',
    wind_speed_unit: metric ? 'kmh' : 'mph',
    timezone: 'auto',
    forecast_days: 5,
  });
  const data = await fetchJSON(`https://api.open-meteo.com/v1/forecast?${params}`);
  const currentDetails = weatherDetails(data.current.weather_code, locale);
  const forecast = data.daily.time.slice(1, 5).map((date, index) => {
    const dailyIndex = index + 1;
    const details = weatherDetails(data.daily.weather_code[dailyIndex], locale);
    const day = new Date(`${date}T12:00:00`).toLocaleDateString(locale, { weekday: 'short' });
    return {
      day,
      hi: Math.round(data.daily.temperature_2m_max[dailyIndex]),
      lo: Math.round(data.daily.temperature_2m_min[dailyIndex]),
      icon: details.icon,
      description: details.description,
    };
  });

  return {
    city: cfg.city || (isChinese ? '北京' : 'New York'),
    temp: Math.round(data.current.temperature_2m),
    description: currentDetails.description,
    humidity: data.current.relative_humidity_2m,
    wind: Math.round(data.current.wind_speed_10m),
    units_speed: metric ? 'km/h' : 'mph',
    icon: currentDetails.icon,
    forecast,
  };
}

module.exports = { fetchOpenMeteoWeather };