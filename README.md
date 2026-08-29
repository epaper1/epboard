# EPBoard — Daily Briefing Dashboard

A modular dashboard that renders daily news, weather, calendar, and more into a clean web page — and generates a **1200×1600 JPEG** image on demand.

## Quick Start

```bash
npm install
npm start          # http://localhost:3000
```

## Endpoints

| Route        | Description                          |
|-------------|--------------------------------------|
| `GET /`     | HTML dashboard (view in browser)     |
| `GET /image`| 1200×1600 JPEG screenshot            |
| `GET /api/data` | Raw JSON from all sections       |

## Configuration

Edit `config.js` to:

- **Choose the display language** — set `locale` to `zh-CN` for Simplified Chinese or `en-US` for English
- **Choose news sources** — populate `news.feeds` with RSS URLs; the defaults use China News Service and People's Daily
- **Cache generated images** — set `image.cacheMinutes` to the number of minutes `/image` should be reused, or `0` to disable caching
- **Reorder / add / remove sections** — just change the `sections` array
- **Enable AI news summaries** — set `news.ai.enabled = true` and provide an OpenAI API key via `OPENAI_API_KEY` env var
- **Add live weather** — get a free key from [OpenWeatherMap](https://openweathermap.org/api) and set `WEATHER_API_KEY` env var
- **Set calendar events** — populate `calendar.events` or integrate an iCal source

Without API keys, the app runs with sample data so you can preview the layout immediately.

The default configuration is a mainland China profile: Simplified Chinese, Beijing weather in metric units, and Chinese RSS sources. The locale also controls dates, section labels, sample content, AI summary language, and OpenWeatherMap's response language. To restore the original English profile, set `locale: 'en-US'` and replace the feed and weather settings as needed.

## Adding a New Section

1. Create `src/sections/mysection.js`:

```js
const template = `
<div class="section mysection">
  <h2>My Section</h2>
  <p>{{message}}</p>
</div>`;

async function getData(config) {
  return { message: 'Hello from my custom section!' };
}

module.exports = { template, getData };
```

2. Add `'mysection'` to the `sections` array in `config.js`.
3. Add styles in `src/styles.css` if needed.

That's it — the section loader picks it up automatically.

## Architecture

```
config.js              ← section list, API keys, settings
src/
  server.js            ← Express server + /image endpoint
  sectionLoader.js     ← dynamically loads section modules
  renderer.js          ← Handlebars HTML rendering
  styles.css           ← all styles (optimized for 1200×1600)
  sections/
    header.js          ← date/title header
    news.js            ← RSS feeds + optional AI summaries
    weather.js         ← OpenWeatherMap integration
    calendar.js        ← daily schedule
```
