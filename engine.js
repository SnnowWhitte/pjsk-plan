/* PJSK 冲榜资源规划 · 计算引擎（纯函数，无依赖）
 * 口径来自《资源规划表 懒人优化版.xlsx》（12/27 版）的《月供自查表》与隐藏计算列。
 * 与原表有意不同的 5 处修正见 README / 页面「口径说明」。
 */
(function (root) {
  'use strict';

  var TODAY_ISO = (function () {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  })();

  // 原表隐藏参数区 AQ9:AQ15
  var RULES = {
    pullsPerWell: 300,
    pinkPerWell: 10,
    pullsPerPink: 10,
    crystalsPerPull: 300,
    firePerPack: 200,
    paid10Threshold: 3000,
    paid10Bonus: 10,
    crystalsPerFire: 10,
    bigCanFire: 10
  };

  // 原表 P37:Q62（角色生日）
  var BIRTHDAYS = [
    { month: 1, day: 8, name: '日野森志步', short: '志步' },
    { month: 1, day: 27, name: '朝比奈真冬', short: '真冬' },
    { month: 1, day: 30, name: '巡音流歌', short: '流歌' },
    { month: 2, day: 10, name: '宵崎奏', short: '奏' },
    { month: 2, day: 17, name: 'KAITO', short: 'KAITO' },
    { month: 3, day: 2, name: '小豆泽心羽', short: '心羽' },
    { month: 3, day: 19, name: '桃井爱莉', short: '爱莉' },
    { month: 4, day: 19, name: '花里实乃理', short: '实乃理' },
    { month: 4, day: 30, name: '东云绘名', short: '绘名' },
    { month: 5, day: 9, name: '天马咲希', short: '咲希' },
    { month: 5, day: 17, name: '天马司', short: '司' },
    { month: 5, day: 25, name: '青柳冬弥', short: '冬弥' },
    { month: 6, day: 24, name: '神代类', short: '类' },
    { month: 7, day: 20, name: '草薙宁宁', short: '宁宁' },
    { month: 7, day: 26, name: '白石杏', short: '杏' },
    { month: 8, day: 11, name: '星乃一歌', short: '一歌' },
    { month: 8, day: 27, name: '晓山瑞希', short: '瑞希' },
    { month: 8, day: 31, name: '初音未来', short: 'miku' },
    { month: 9, day: 9, name: '凤笑梦', short: '笑梦' },
    { month: 10, day: 5, name: '桐谷遥', short: '遥' },
    { month: 10, day: 27, name: '望月穗波', short: '穗波' },
    { month: 11, day: 5, name: 'MEIKO', short: 'MEIKO' },
    { month: 11, day: 12, name: '东云彰人', short: '彰人' },
    { month: 12, day: 6, name: '日野森雫', short: '雫' },
    { month: 12, day: 27, name: '镜音铃', short: '铃' },
    { month: 12, day: 27, name: '镜音连', short: '连' }
  ];

  function opt(id, label, note, free, paid, fire, price, extra) {
    var o = { id: id, label: label, note: note, free: free || 0, paid: paid || 0, fire: fire || 0, price: price || 0 };
    if (extra) Object.assign(o, extra);
    return o;
  }

  // 原表 Q5:U30 选项表，按 9 个「月供」分类拆开
  var CATEGORIES = [
    {
      key: 'card', title: '月卡买哪一档？',
      hint: '月卡每天给免费水，每月给付费水。',
      options: [
        opt('c0', '不氪月卡', '0 元', 0, 0, 0, 0),
        opt('c1', '基础版月卡（18 块）', '免费水 20/天 · 付费水 360/月 · 18 元/月', 20, 360, 0, 18),
        opt('c2', '豪华版月卡（30 块）', '免费水 40/天 · 付费水 610/月 · 30 元/月', 40, 610, 0, 30),
        opt('c3', '珍藏版月卡（138 块）', '免费水 100/天 · 付费水 2,860/月 · 138 元/月', 100, 2860, 0, 138)
      ]
    },
    {
      key: 'fufu', title: '烤森月卡要买吗？',
      hint: '按整月累计付费水。',
      options: [
        opt('f0', '不氪烤森月卡', '0 元', 0, 0, 0, 0),
        opt('f1', '烤森月卡', '付费水 1,380/月 · 68 元/月', 0, 1380, 9, 68)
      ]
    },
    {
      key: 'pass', title: '通行证买哪种？',
      hint: '通行证按月计，免费水、付费水和火量都按整月累计；只有「我的世界通行证 / 通行证组合」带 500 火/月。',
      options: [
        opt('p0', '不氪通行证', '0 元', 0, 0, 0, 0),
        opt('p1', '白金通行证', '免费水 4,200/月 · 付费水 1,390/月 · 68 元/月', 4200, 1390, 0, 68),
        opt('p2', '白金通行证-进阶', '免费水 5,000/月 · 付费水 4,400/月 · 98 元/月', 5000, 4400, 0, 98),
        opt('p3', '我的世界通行证', '付费水 2,010/月 · 火 500/月 · 98 元/月', 0, 2010, 500, 98),
        opt('p4', '通行证组合', '免费水 5,000/月 · 付费水 6,410/月 · 火 500/月 · 166 元/月', 5000, 6410, 500, 166)
      ]
    },
    {
      key: 'greenpack', title: '绿券（每月二十抽）要买吗？',
      hint: '买的话约等于每月多 20 抽，算作绿抽，用来抵扣抽卡消耗。',
      options: [
        opt('g0', '不买绿券', '0 元', 0, 0, 0, 0),
        opt('g1', '每月二十抽', '约 20 抽/月（绿抽）· 136 元/月', 6000, 0, 0, 136)
      ]
    },
    {
      key: 'weeklypull', title: '每周一抽要买吗？',
      hint: '约等于每周多 1 抽，算作绿抽。',
      options: [
        opt('w0', '不买', '0 元', 0, 0, 0, 0),
        opt('w1', '每周一抽', '约 1 抽/周（绿抽）· 6 元/周', 300, 0, 0, 6)
      ]
    },
    {
      key: 'badge', title: '闪耀徽章兑换所是否要自行计算？',
      hint: '部分人兑换次数快用完了：新手直接选「是」；老东西选「否」，自己看剩余兑换次数另外算。部分服务器没有这个兑换所，如果没有这个兑换所请选「否」。',
      options: [
        opt('y1', '是（按每周 500 自动算）', '每周兑换所 500 免费水 + 10 火正常计入', 0, 0, 0, 0, { weeklyExchange: true }),
        opt('y0', '否（自己算）', '每周兑换所 500 免费水 + 10 火按 0 计', 0, 0, 0, 0)
      ]
    },
    {
      key: 'birthday', title: '生日礼包怎么买？',
      hint: '按计算基准日到活动日之间的角色生日数量计算，每个生日买一次。',
      options: [
        opt('b0', '生日不买', '0 元', 0, 0, 0, 0),
        opt('b1', '生日礼包 1', '每次生日：420 免费水 + 20 火 · 12 元', 420, 0, 20, 12),
        opt('b2', '生日礼包 2', '每次生日：630 免费水 · 18 元', 630, 0, 0, 18),
        opt('b3', '生日礼包 3（官网）', '每次生日：1,050 免费水 + 20 火 · 30 元', 1050, 0, 20, 30),
        opt('b4', '生日全买', '每次生日：1,050 免费水 + 40 火 · 60 元', 1050, 0, 40, 60),
        opt('b5', '孩子们我是 b 服', '每次生日：1,050 免费水 + 20 火 · 30 元', 1050, 0, 20, 30)
      ]
    },
    {
      key: 'firepack', title: '火不够时，用付费水买火罐礼包吗？',
      hint: '200 火/包，每包 1,500 付费水；最多每周 1 包。选了才会自动补。',
      options: [
        opt('fp0', '不买火罐包', '火不够就按水晶折算', 0, 0, 0, 0),
        opt('fp1', '火罐礼包', '200 火/包 · 1,500 付费水/包（自动算要几包）', 0, -1500, 200, 0, { autoPacks: true })
      ]
    },
    {
      key: 'paid10', title: '付费十抽要不要抽？',
      hint: '花 1,500 付费水，抽卡时多抵 10 抽。',
      options: [
        opt('j0', '不抽付费十抽', '0 元', 0, 0, 0, 0),
        opt('j1', '抽付费十抽', '多抵 10 抽 · 花 1,500 付费水', 0, -1500, 0, 0, { bonus10: true })
      ]
    },
    {
      key: 'webpack', title: '官网火罐包要买吗？',
      hint: '18 元/周，50 火/周，按周数累计。',
      options: [
        opt('k0', '不买', '0 元', 0, 0, 0, 0),
        opt('k1', '官网火罐包', '50 火/周 · 18 元/周', 0, 0, 50, 18)
      ]
    }
  ];

  var CATEGORY_BY_KEY = {};
  CATEGORIES.forEach(function (c) { CATEGORY_BY_KEY[c.key] = c; });

  var NONE_CHOICES = {
    card: 'c0', fufu: 'f0', pass: 'p0', greenpack: 'g0', weeklypull: 'w0',
    badge: 'y1', birthday: 'b0', firepack: 'fp0', paid10: 'j0', webpack: 'k0'
  };

  // 原表当前填法（C3:K3 与 D13:D21）
  var SHEET_SAMPLE = {
    baseDate: TODAY_ISO,
    eventDate: '2027-06-08',
    gap: 20,
    needFire: 10000,
    bigCan: 399, smallCan: 341, stamina: 350,
    pink: 26, green: 8, freeWater: 42700, paidWater: 100, pulls: 900,
    choices: {
      card: 'c3', fufu: 'f0', pass: 'p4', greenpack: 'g0', weeklypull: 'w1',
      badge: 'y1', birthday: 'b4', firepack: 'fp0', paid10: 'j1', webpack: 'k0'
    }
  };

  var BLANK_STATE = {
    baseDate: TODAY_ISO,
    eventDate: '',
    gap: '',
    needFire: '',
    bigCan: 0, smallCan: 0, stamina: 0,
    pink: 0, green: 0, freeWater: 0, paidWater: 0, pulls: 0,
    choices: Object.assign({}, NONE_CHOICES)
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function parseISODate(s) {
    if (typeof s !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = Date.UTC(y, mo - 1, d);
    var dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return t;
  }
  function isoOf(t) {
    var d = new Date(t);
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }
  function addDays(t, n) { return t + n * 86400000; }
  // 一年后（2/29 顺延到 3/1，和 Date.UTC 的归一化一致）
  function addOneYear(t) {
    var d = new Date(t);
    return Date.UTC(d.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate());
  }
  function excelWeekday(t) { return new Date(t).getUTCDay() + 1; } // Sunday=1 ... Saturday=7

  // 完整自然月数：base → EOMONTH(活动日)+1（原表 AQ4，去掉 "ym" 的年回绕）
  function fullMonthsBetween(t1, t2) {
    var a = new Date(t1), b = new Date(t2);
    var m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
    if (b.getUTCDate() < a.getUTCDate()) m -= 1;
    return m;
  }
  function firstOfNextMonth(t) {
    var d = new Date(t);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  }

  function period(baseT, eventT) {
    var nextMonthFirst = firstOfNextMonth(eventT);
    var months = baseT >= nextMonthFirst ? 0 : Math.max(0, fullMonthsBetween(baseT, nextMonthFirst));
    // 原表 AQ5：按周（周日起算）对齐后取整
    var e = addDays(eventT, 7 - excelWeekday(eventT));
    var b = addDays(baseT, 7 - excelWeekday(baseT));
    var weeks = Math.max(0, Math.floor((e - b) / (7 * 86400000)));
    var days = Math.max(0, Math.floor((eventT - baseT) / 86400000));
    var yearsFactor = Math.max(1, Math.floor(days / 365) + 1);
    return { months: months, weeks: weeks, days: days, yearsFactor: yearsFactor };
  }

  function birthdaysBetween(baseT, eventT) {
    var b = new Date(baseT), e = new Date(eventT);
    var out = [];
    BIRTHDAYS.forEach(function (bd) {
      for (var y = b.getUTCFullYear(); y <= e.getUTCFullYear(); y++) {
        var t = Date.UTC(y, bd.month - 1, bd.day);
        if (t >= baseT && t <= eventT) out.push({ date: isoOf(t), name: bd.name, short: bd.short });
      }
    });
    out.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : (x.name < y.name ? -1 : 1); });
    return out;
  }

  function toInt(v) {
    if (typeof v === 'number') return Math.trunc(v);
    if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) return parseInt(v, 10);
    return NaN;
  }

  function chosenOptions(choices) {
    var out = {};
    var errors = [];
    CATEGORIES.forEach(function (c) {
      var id = (choices || {})[c.key] || NONE_CHOICES[c.key];
      var o = c.options.filter(function (x) { return x.id === id; })[0];
      if (!o) { errors.push('月供选项「' + c.title + '」无效'); o = c.options[0]; }
      out[c.key] = o;
    });
    return { chosen: out, errors: errors };
  }

  function calc(state) {
    var errors = [];
    var baseT = parseISODate(state.baseDate);
    var gapUnknown = state.gap === 'unknown';
    // 目标活动编号不知道：日期也不参与计算，统一按基准日一年后估算周期
    var eventT = gapUnknown ? (baseT === null ? null : addOneYear(baseT)) : parseISODate(state.eventDate);
    if (baseT === null) errors.push('计算基准日格式不对');
    if (!gapUnknown && eventT === null) errors.push('请填写目标活动开始日期');
    if (baseT !== null && eventT !== null && eventT < baseT) errors.push('活动日期不能早于计算基准日');

    var numeric = {};
    var numericFields = [
      ['gap', '活动间隔', true], ['needFire', '活动所需火量', true],
      ['bigCan', '大火罐', false], ['smallCan', '小火罐', false], ['stamina', '非火罐体力', false],
      ['pink', '粉票', false], ['green', '绿抽', false], ['freeWater', '免费水', false],
      ['paidWater', '付费水', false], ['pulls', '计划抽数', false]
    ];
    numericFields.forEach(function (f) {
      var key = f[0], label = f[1], required = f[2];
      if (key === 'gap' && gapUnknown) { numeric.gap = 0; return; }
      var raw = state[key];
      var blank = raw === '' || raw === undefined || raw === null;
      if (required && blank) { errors.push('请填写' + label); numeric[key] = 0; return; }
      var n = toInt(blank ? 0 : raw);
      if (isNaN(n) || n < 0) errors.push(label + '要填 0 或正整数');
      numeric[key] = isNaN(n) ? 0 : n;
    });
    if (numeric.gap > 1e6) errors.push('活动间隔数字太大');

    var co = chosenOptions(state.choices);
    errors = errors.concat(co.errors);
    if (errors.length) return { ok: false, errors: errors };

    var C = co.chosen.card, F = co.chosen.fufu, P = co.chosen.pass, G = co.chosen.greenpack,
      W = co.chosen.weeklypull, BD = co.chosen.badge, B = co.chosen.birthday, FP = co.chosen.firepack,
      J = co.chosen.paid10, K = co.chosen.webpack;

    var per = period(baseT, eventT);
    var months = per.months, weeks = per.weeks, days = per.days, yearsFactor = per.yearsFactor;
    var bdays = birthdaysBetween(baseT, eventT);
    var nb = bdays.length;
    var pulls = numeric.pulls;

    // ---- 免费水（对应原表 AC15；不含绿券/每周一抽折算的绿抽）----
    var fwParts = [
      { label: '通行证', value: P.free * months },
      { label: '月卡（按天）', value: C.free * days },
      { label: '每周兑换所', value: BD.weeklyExchange ? Math.min(weeks * 500, yearsFactor * 30 * 500) : 0 },
      { label: '活动 / 剧情 / 演唱会', value: 1200 * numeric.gap },
      { label: '每日登录', value: 50 * days },
      { label: '每周挑战', value: 220 * weeks },
      { label: '生日礼包', value: B.free * nb },
      { label: '活动宝箱', value: 180 * numeric.gap }
    ];
    var freeGain = fwParts.reduce(function (s, x) { return s + x.value; }, 0);

    // ---- 火（对应原表 AJ17:AJ23；不含火罐礼包/官网火罐包）----
    var fireParts = [
      { label: '烤森通行证', value: P.fire * months }, // 原表固定500；改为随通行证选项（我的世界/组合为500/月）
      { label: '每周兑换所', value: BD.weeklyExchange ? 10 * weeks : 0 },
      { label: '每周分享', value: Math.min(5 * weeks, yearsFactor * 30 * 5) },
      { label: '活动兑换所', value: 10 * numeric.gap },
      { label: '生日礼包', value: B.fire * nb },
      { label: '烤森转换器', value: 9 * days }
    ];
    var fireGrind = fireParts.reduce(function (s, x) { return s + x.value; }, 0);

    var currentFire = numeric.smallCan + numeric.stamina + RULES.bigCanFire * numeric.bigCan;
    var shortBefore = numeric.needFire - currentFire - fireGrind;
    var webFire = K.fire * weeks;

    // 火罐礼包：只有选了「火罐礼包」才计入；数量先扣掉官网火罐包
    var packs = 0;
    if (FP.autoPacks) {
      var needPacksFire = numeric.needFire - currentFire - fireGrind - webFire;
      packs = Math.max(0, Math.min(Math.ceil(Math.max(0, needPacksFire) / RULES.firePerPack), weeks));
    }
    var packFire = packs * RULES.firePerPack;
    var fireStart = currentFire + fireGrind + webFire + packFire;
    var fireShort = Math.max(0, numeric.needFire - fireStart);
    var crystals = fireShort * RULES.crystalsPerFire;
    var fireLeft = Math.max(0, fireStart - numeric.needFire);

    // ---- 付费水（对应原表 AJ4:AJ11）----
    var pwParts = [
      { label: '月卡', value: C.paid * months },
      { label: '烤森月卡', value: F.paid * months },
      { label: '通行证', value: P.paid * months },
      { label: '付费十抽', value: J.paid },
      { label: '火罐礼包', value: FP.paid * packs }
    ];
    var paidNet = pwParts.reduce(function (s, x) { return s + x.value; }, 0);
    var paidBalance = numeric.paidWater + paidNet;

    // ---- 抽卡（对应原表 AC36:AC42，v1.2 规则）----
    // 绿抽：现有 + 绿券（每月20抽，仅当计划抽数>0）+ 每周一抽
    var greenPackWater = pulls === 0 ? 0 : G.free * months;
    var greenEarnedPulls = Math.round((greenPackWater + W.free * weeks) / RULES.crystalsPerPull);
    var greenTotal = numeric.green + greenEarnedPulls;
    var wells = Math.floor(pulls / RULES.pullsPerWell);
    var pinkTickets = Math.min(numeric.pink, wells * RULES.pinkPerWell);
    var pinkPulls = pinkTickets * RULES.pullsPerPink;
    var paid10Bonus = J.bonus10 ? RULES.paid10Bonus : 0;
    var covered = greenTotal + pinkPulls + paid10Bonus;
    var remainingPulls = Math.max(0, pulls - covered);
    var pullCost = remainingPulls * RULES.crystalsPerPull;
    var greenLeft = Math.max(0, greenTotal - pulls);

    // ---- 免费水结余 & 补氪 ----
    var freeBalance = freeGain + numeric.freeWater - pullCost - crystals;
    var freeShort = Math.max(0, -freeBalance);
    var extraTopUp = Math.max(0, freeShort - paidBalance);
    var paidAfter = Math.max(0, paidBalance - freeShort);

    // ---- 花费（对应原表 K29）----
    var spendParts = [
      { label: '月卡', value: C.price * months },
      { label: '烤森月卡', value: F.price * months },
      { label: '通行证', value: P.price * months },
      { label: '绿券', value: G.price * months },
      { label: '每周一抽', value: W.price * weeks },
      { label: '生日礼包', value: B.price * nb },
      { label: '官网火罐包', value: K.price * weeks }
    ];
    var spend = spendParts.reduce(function (s, x) { return s + x.value; }, 0);

    return {
      ok: true,
      errors: [],
      inputs: {
        baseDate: state.baseDate, eventDate: isoOf(eventT),
        gap: gapUnknown ? null : numeric.gap, gapUnknown: gapUnknown,
        badgeWeekly: !!BD.weeklyExchange,
        needFire: numeric.needFire, pulls: pulls
      },
      period: per,
      birthdays: bdays,
      free: {
        parts: fwParts, gain: freeGain, current: numeric.freeWater,
        pullCost: pullCost, crystalCost: crystals, balance: freeBalance, short: freeShort
      },
      fire: {
        current: currentFire, parts: fireParts, grind: fireGrind,
        webFire: webFire, packs: packs, packFire: packFire,
        start: fireStart, need: numeric.needFire, shortBefore: shortBefore,
        short: fireShort, crystals: crystals, left: fireLeft
      },
      paid: {
        parts: pwParts, net: paidNet, current: numeric.paidWater, balance: paidBalance,
        usedForShort: Math.min(freeShort, Math.max(0, paidBalance)),
        extraTopUp: extraTopUp, afterShort: paidAfter
      },
      pulls: {
        planned: pulls, wells: wells, greenCurrent: numeric.green, greenEarned: greenEarnedPulls,
        greenTotal: greenTotal, pinkTickets: pinkTickets, pinkPulls: pinkPulls,
        paid10Bonus: paid10Bonus, covered: covered, remaining: remainingPulls,
        cost: pullCost, greenLeft: greenLeft
      },
      spend: { parts: spendParts, total: spend },
      checks: {
        fireOK: fireStart >= numeric.needFire,
        freeOK: freeShort === 0,
        topUpNeeded: extraTopUp > 0
      }
    };
  }

  var api = {
    TODAY_ISO: TODAY_ISO, RULES: RULES, BIRTHDAYS: BIRTHDAYS, CATEGORIES: CATEGORIES,
    NONE_CHOICES: NONE_CHOICES, SHEET_SAMPLE: SHEET_SAMPLE, BLANK_STATE: BLANK_STATE,
    clone: clone, parseISODate: parseISODate, calc: calc,
    period: period, birthdaysBetween: birthdaysBetween
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PJSKPlan = api;
})(typeof window !== 'undefined' ? window : globalThis);
