const fs = require('fs');
const path = require('path');
const engine = require('../engine.js');
const scenarios = JSON.parse(fs.readFileSync(path.join(__dirname, 'scenarios.json'), 'utf8'));
const ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'expected.json'), 'utf8'));
let fails = 0;
function chk(label, a, b) {
  if (a !== b) { console.log('MISMATCH', label, 'engine=', a, 'ref=', b); fails++; }
}
scenarios.forEach((s, i) => {
  const r = engine.calc(s);
  const e = ref[i];
  if (!r.ok) { console.log('CASE', i, 'engine error', r.errors); fails++; return; }
  chk(`[${i}] eventDate`, r.inputs.eventDate, e.eventDate);
  chk(`[${i}] gapUnknown`, r.inputs.gapUnknown, e.gapUnknown);
  chk(`[${i}] badgeWeekly`, r.inputs.badgeWeekly, e.badgeWeekly);
  chk(`[${i}] months`, r.period.months, e.months);
  chk(`[${i}] weeks`, r.period.weeks, e.weeks);
  chk(`[${i}] days`, r.period.days, e.days);
  chk(`[${i}] yearsFactor`, r.period.yearsFactor, e.yearsFactor);
  chk(`[${i}] birthdayCount`, r.birthdays.length, e.birthdayCount);
  chk(`[${i}] freeGain`, r.free.gain, e.freeGain);
  chk(`[${i}] pullCost`, r.pulls.cost, e.pullCost);
  chk(`[${i}] freeBalance`, r.free.balance, e.freeBalance);
  chk(`[${i}] freeShort`, r.free.short, e.freeShort);
  chk(`[${i}] fireGrind`, r.fire.grind, e.fireGrind);
  chk(`[${i}] currentFire`, r.fire.current, e.currentFire);
  chk(`[${i}] webFire`, r.fire.webFire, e.webFire);
  chk(`[${i}] packs`, r.fire.packs, e.packs);
  chk(`[${i}] fireStart`, r.fire.start, e.fireStart);
  chk(`[${i}] fireShort`, r.fire.short, e.fireShort);
  chk(`[${i}] crystals`, r.fire.crystals, e.crystals);
  chk(`[${i}] fireLeft`, r.fire.left, e.fireLeft);
  chk(`[${i}] shortBefore`, r.fire.shortBefore, e.shortBefore);
  chk(`[${i}] paidNet`, r.paid.net, e.paidNet);
  chk(`[${i}] paidBalance`, r.paid.balance, e.paidBalance);
  chk(`[${i}] extraTopUp`, r.paid.extraTopUp, e.extraTopUp);
  chk(`[${i}] paidAfter`, r.paid.afterShort, e.paidAfter);
  chk(`[${i}] greenEarned`, r.pulls.greenEarned, e.greenEarned);
  chk(`[${i}] greenTotal`, r.pulls.greenTotal, e.greenTotal);
  chk(`[${i}] pinkTickets`, r.pulls.pinkTickets, e.pinkTickets);
  chk(`[${i}] paid10Bonus`, r.pulls.paid10Bonus, e.paid10Bonus);
  chk(`[${i}] covered`, r.pulls.covered, e.covered);
  chk(`[${i}] remaining`, r.pulls.remaining, e.remaining);
  chk(`[${i}] greenLeft`, r.pulls.greenLeft, e.greenLeft);
  chk(`[${i}] spendTotal`, r.spend.total, e.spendTotal);
  // parts cross-check
  for (const [k, v] of Object.entries(e.freeParts)) {
    const map = { pass: '通行证', card: '月卡（按天）', exchange: '每周兑换所', events: '活动 / 剧情 / 演唱会', login: '每日登录', challenge: '每周挑战', birthday: '生日礼包', boxes: '活动宝箱' };
    const part = r.free.parts.find(p => p.label === map[k]);
    chk(`[${i}] freePart ${k}`, part ? part.value : undefined, v);
  }
  for (const [k, v] of Object.entries(e.fireParts)) {
    const map = { fufu: '烤森通行证', exchange: '每周兑换所', share: '每周分享', events: '活动兑换所', birthday: '生日礼包', convert: '烤森转换器' };
    const part = r.fire.parts.find(p => p.label === map[k]);
    chk(`[${i}] firePart ${k}`, part ? part.value : undefined, v);
  }
  console.log('case', i, 'ok:', r.free.gain, r.fire.start, r.paid.balance, r.spend.total);
});
console.log(fails ? `FAILED: ${fails}` : 'ALL OK');
process.exit(fails ? 1 : 0);
