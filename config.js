module.exports = {
  // Server
  port: process.env.PORT || 80,

  // Display locale: 'zh-CN' for Simplified Chinese or 'en-US' for English
  locale: 'zh-CN',

  // Image output — 13.3" E6 color e-paper (1200×1600)
  image: {
    width: 1200,
    height: 1600,
    format: 'jpeg',         // 'png' (lossless, best for dithering) or 'jpeg'
    quality: 90,           // JPEG quality (1-100), ignored for PNG
    cacheMinutes: 5,       // Reuse a generated image for this many minutes
  },

  // Sections to render, in order. Each entry is the module name under src/sections/.
  // You can reorder, remove, or add new section names here.
  sections: [
    'header',
    'news',
    'calendar',
  ],

  // --- Section-specific settings ---

  news: {
    // RSS feeds to pull headlines from (used by the built-in news fetcher)
    feeds: [
      //'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml',
      //'https://feeds.bbci.co.uk/news/rss.xml',
      'https://www.chinanews.com.cn/rss/scroll-news.xml',
      'https://www.ithome.com/rss/',
      'http://www.people.com.cn/rss/politics.xml',
    ],
    maxItems: 10,
    // Set to an OpenAI-compatible base URL + key to enable AI summarisation
    ai: {
      enabled: false,
      baseUrl: 'https://api.openai.com/v1',
      apiKey: process.env.OPENAI_API_KEY || '',
      model: 'gpt-4o-mini',
    },
  },

  weather: {
    // OpenWeatherMap (free tier)
    apiKey: process.env.WEATHER_API_KEY || '',
    lat: 39.9042,
    lon: 116.4074,
    units: 'metric',  // 'metric' or 'imperial'
    city: '北京',
  },

  calendar: {
    // Static events — swap for an iCal fetch if desired
    events: [],
  },
};
