module.exports = {
  // Server
  port: process.env.PORT || 80,

  // Image output — 13.3" E6 color e-paper (1200×1600)
  image: {
    width: 1200,
    height: 1600,
    format: 'jpeg',         // 'png' (lossless, best for dithering) or 'jpeg'
    quality: 90,           // JPEG quality (1-100), ignored for PNG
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
      'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml',
      'https://feeds.bbci.co.uk/news/rss.xml',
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
    lat: 40.7128,
    lon: -74.0060,
    units: 'imperial',  // 'metric' or 'imperial'
    city: 'New York',
  },

  calendar: {
    // Static events — swap for an iCal fetch if desired
    events: [],
  },
};
