const template = `
<div class="section calendar">
  <h2>📅 Today's Schedule</h2>
  {{#if events.length}}
  <ul class="cal-list">
    {{#each events}}
    <li>
      <span class="cal-time">{{time}}</span>
      <span class="cal-title">{{title}}</span>
    </li>
    {{/each}}
  </ul>
  {{else}}
  <p class="cal-empty">No events scheduled today.</p>
  {{/if}}
</div>`;

async function getData(config) {
  const cfg = config.calendar || {};

  // If static events are provided in config, use them
  if (cfg.events && cfg.events.length) {
    return { events: cfg.events };
  }

  // Default sample events
  return {
    events: [
      { time: '09:00', title: 'Team Standup' },
      { time: '11:30', title: 'Design Review' },
      { time: '13:00', title: 'Lunch with Alex' },
      { time: '15:00', title: 'Sprint Planning' },
      { time: '17:30', title: 'Gym' },
    ],
  };
}

module.exports = { template, getData };
