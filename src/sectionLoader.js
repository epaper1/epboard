const fs = require('fs');
const path = require('path');

/**
 * Loads section modules listed in config.sections.
 * Each section module exports { name, template, getData }.
 */
function loadSections(sectionNames) {
  const sections = [];
  for (const name of sectionNames) {
    const modPath = path.join(__dirname, 'sections', `${name}.js`);
    if (!fs.existsSync(modPath)) {
      console.warn(`Section "${name}" not found at ${modPath} — skipping`);
      continue;
    }
    const mod = require(modPath);
    sections.push({ name, ...mod });
  }
  return sections;
}

/**
 * Run getData() on every loaded section, returning { sectionName: data }.
 */
async function gatherData(sections, config) {
  const results = {};
  await Promise.all(
    sections.map(async (s) => {
      try {
        results[s.name] = await s.getData(config);
      } catch (err) {
        console.error(`Section "${s.name}" failed:`, err.message);
        results[s.name] = { error: err.message };
      }
    }),
  );
  return results;
}

module.exports = { loadSections, gatherData };
