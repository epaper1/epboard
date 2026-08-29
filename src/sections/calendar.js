const { getLocale, getStrings } = require('../localization');

const template = `
<div class="section calendar">
  <h2>📅 {{heading}}</h2>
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
  <p class="cal-empty">{{emptyMessage}}</p>
  {{/if}}
</div>`;

async function getData(config) {
  const cfg = config.calendar || {};
  const strings = getStrings(config);

  // If static events are provided in config, use them
  if (cfg.events && cfg.events.length) {
    return { heading: strings.schedule, emptyMessage: strings.noEvents, events: cfg.events };
  }

  // Default sample events
  const events = getLocale(config) === 'zh-CN'
    ? [
      { time: '09:00', title: '团队晨会' },
      { time: '11:30', title: '设计评审' },
      { time: '13:00', title: '午餐' },
      { time: '15:00', title: '迭代计划会' },
      { time: '17:30', title: '健身' },
    ]
    : [
      { time: '09:00', title: 'Team Standup' },
      { time: '11:30', title: 'Design Review' },
      { time: '13:00', title: 'Lunch with Alex' },
      { time: '15:00', title: 'Sprint Planning' },
      { time: '17:30', title: 'Gym' },
    ];
  return {
    heading: strings.schedule,
    emptyMessage: strings.noEvents,
    events,
  };
}

module.exports = { template, getData };
