const translations = {
  'en-US': {
    title: 'Daily Briefing',
    topStories: 'Top Stories',
    schedule: "Today's Schedule",
    noEvents: 'No events scheduled today.',
    weather: 'Weather',
    humidity: 'Humidity',
    wind: 'Wind',
  },
  'zh-CN': {
    title: '每日简报',
    topStories: '要闻',
    schedule: '今日安排',
    noEvents: '今天没有安排。',
    weather: '天气',
    humidity: '湿度',
    wind: '风速',
  },
};

function getLocale(config = {}) {
  return config.locale === 'zh-CN' ? 'zh-CN' : 'en-US';
}

function getStrings(config = {}) {
  return translations[getLocale(config)];
}

function getOpenWeatherLocale(config = {}) {
  return getLocale(config) === 'zh-CN' ? 'zh_cn' : 'en';
}

module.exports = { getLocale, getStrings, getOpenWeatherLocale };