const Handlebars = require('handlebars');

// Register a length helper so templates can check {{#if events.length}}
Handlebars.registerHelper('length', function (arr) {
  return Array.isArray(arr) ? arr.length : 0;
});

const layoutTemplate = Handlebars.compile(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=1200" />
  <title>Daily Briefing</title>
  <style>{{{css}}}</style>
</head>
<body>
  <div class="board">
    {{{sectionsHtml}}}
  </div>
</body>
</html>`);

/**
 * Render the full HTML page from section modules + data.
 */
function renderPage(sections, data, css) {
  let sectionsHtml = '';
  for (const section of sections) {
    const tpl = Handlebars.compile(section.template);
    sectionsHtml += tpl(data[section.name] || {});
  }
  return layoutTemplate({ css, sectionsHtml });
}

module.exports = { renderPage };
