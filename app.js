(function () {
  'use strict';

  var I18N = window.PJSK_I18N;
  var lang = I18N ? I18N.detectLang() : 'zh-CN';

  function T(s, vars) {
    var out = I18N ? I18N.translate(lang, s) : s;
    if (vars) {
      out = out.replace(/\{(\w+)\}/g, function (m, k) {
        return vars[k] != null ? vars[k] : m;
      });
    }
    return out;
  }

  var engine = window.PJSKPlan;
  if (!engine) {
    var m = document.getElementById('main');
    if (m) m.textContent = T('计算引擎没有加载成功，请刷新页面。');
    return;
  }

  // ---------------- steps ----------------
  var STEPS = [];
  function buildSteps() {
    STEPS = [
      { type: 'date', section: T('活动'), title: T('目标活动哪天开始？'), hint: T('填活动开始日期。所有收入都算到这一天（含当天）。不懂日期可以找会用 bot 的人帮忙查。'), easy: T('实在不会，日期直接填一年后。'), key: 'eventDate' },
      { type: 'number', section: T('活动'), title: T('离目标活动还有几期？'), hint: T('目标活动编号 − 当前活动编号。比如现在 187 期、目标 207 期，就填 20。'), easy: T('不知道的话，选下面的「不知道」。'), key: 'gap', suffix: T('期') },
      { type: 'number', section: T('活动'), title: T('这次活动需要多少火？'), hint: T('义诊结果，或者按全程火自己估的数。'), key: 'needFire', suffix: T('火') },
      {
        type: 'group', section: T('账号'), title: T('号上现在有多少火？'), hint: T('大火罐 1 个 = 10 火；非火罐体力按你数好的填。'),
        fields: [
          { key: 'bigCan', label: T('大火罐'), suffix: T('个'), note: T('1 个 = 10 火') },
          { key: 'smallCan', label: T('小火罐'), suffix: T('个') },
          { key: 'stamina', label: T('非火罐体力'), suffix: T('火') }
        ]
      },
      {
        type: 'group', section: T('账号'), title: T('号上现在有多少水、券？'), hint: T('免费水 = 抽卡页面总水量 − 付费水。'),
        fields: [
          { key: 'freeWater', label: T('免费水'), suffix: T('水') },
          { key: 'paidWater', label: T('付费水'), suffix: T('水') },
          { key: 'pink', label: T('粉票'), suffix: T('张') },
          { key: 'green', label: T('绿抽'), suffix: T('抽') },
          { key: 'pulls', label: T('这次计划抽多少'), suffix: T('抽'), note: T('本池想下的总抽数') }
        ]
      }
    ];
    engine.CATEGORIES.forEach(function (cat) {
      STEPS.push({
        type: 'choice', section: T('月供'), title: T(cat.title), hint: T(cat.hint),
        catKey: cat.key,
        options: cat.options.map(function (o) {
          return { id: o.id, label: T(o.label), note: T(o.note) };
        })
      });
    });
  }
  var MONTHLY_START = 5;
  var CARD_RES_STEP = 4;
  var TOTAL = 0;

  // ---------------- state ----------------
  var state = engine.clone(engine.SHEET_SAMPLE);
  var screen = 'home'; // home | step | result
  var stepIndex = 0;
  var errorMsg = '';
  var advanceTimer = null;
  var lockUntil = 0;
  var lastResult = null;

  var main = document.getElementById('main');
  var stepCount = document.getElementById('stepCount');
  var clearBtn = document.getElementById('clearBtn');
  var resultBtn = document.getElementById('resultBtn');
  var progress = document.getElementById('progress');
  var progressFill = document.getElementById('progressFill');
  var toastEl = document.getElementById('toast');
  var langSelect = document.getElementById('langSelect');
  var toastTimer = null;

  // ---------------- utilities ----------------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) {
    var x = Number(n);
    if (!isFinite(x)) x = 0;
    return x.toLocaleString(I18N ? I18N.localeOf(lang) : 'zh-CN', { maximumFractionDigits: 0 });
  }
  function fmtSigned(n) {
    var x = Number(n) || 0;
    if (x > 0) return '+' + fmt(x);
    if (x < 0) return '−' + fmt(Math.abs(x));
    return '0';
  }
  function fmtInput(v) {
    if (v === '' || v === null || v === undefined) return '';
    var x = Number(v);
    if (!isFinite(x)) return '';
    return x === 0 ? '0' : fmt(x);
  }
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2300);
  }
  function cancelAdvance() {
    if (advanceTimer) { clearTimeout(advanceTimer); advanceTimer = null; }
  }
  function setChrome() {
    var isHome = screen === 'home';
    clearBtn.hidden = isHome;
    resultBtn.hidden = !(screen === 'step' && lastResult);
    stepCount.hidden = isHome;
    progress.hidden = isHome;
    if (!isHome) {
      var pct = screen === 'result' ? 100 : Math.round((stepIndex + 1) / TOTAL * 100);
      progressFill.style.width = pct + '%';
      stepCount.textContent = screen === 'result' ? T('结果') : (stepIndex + 1) + ' / ' + TOTAL;
    }
  }
  function scrollTopNow() {
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
  }
  function clearError() {
    if (!errorMsg) return;
    errorMsg = '';
    var el = document.getElementById('stepError');
    if (el) { el.hidden = true; el.textContent = ''; }
  }
  function oneYearLaterISO() {
    var t = engine.parseISODate(state.baseDate);
    if (t === null) t = engine.parseISODate(engine.TODAY_ISO);
    if (t === null) return '';
    var d = new Date(t);
    var out = new Date(Date.UTC(d.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate()));
    return out.getUTCFullYear() + '-' + String(out.getUTCMonth() + 1).padStart(2, '0') + '-' + String(out.getUTCDate()).padStart(2, '0');
  }
  function botNote() {
    return '<p class="tip bot-note">' + esc(T('活动可以用 bot 来查看，本网站不提供 bot。')) + '</p>';
  }
  function syncGapUnknownUI() {
    var btn = main.querySelector('[data-action="gapUnknown"]');
    if (!btn) return;
    var on = state.gap === 'unknown';
    btn.classList.toggle('selected', on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
  }

  // ---------------- landing ----------------
  function renderHome() {
    main.innerHTML = [
      '<section class="screen landing">',
      '  <div class="hero-head">',
      '    <span class="logo-badge logo-badge-lg"><img src="assets/logo.png" alt=""></span>',
      '    <div class="hero-meta">',
      '      <p class="eyebrow">PJSK TIER RESOURCE PLANNER</p>',
      '      <p class="byline">by SnnowWhitte</p>',
      '    </div>',
      '  </div>',
      '  <h1>' + esc(T('PJSK冲榜资源规划')) + '</h1>',
      '  <p class="lede">' + esc(T('算到目标活动开始前：够不够火、抽完还能剩多少水、要花多少钱。')) + '</p>',
      '  <div class="landing-actions">',
      '    <button class="btn btn-primary btn-lg" type="button" data-action="startBlank">' + esc(T('开始填写')) + '</button>',
      '    <button class="btn btn-secondary btn-lg" type="button" data-action="startSample">' + esc(T('看示例结果')) + '</button>',
      '  </div>',
      '  <p class="notice">' + T('如果会做mfy名片请联系{qq}，有偿找人做名片', { qq: '<strong>2847223426</strong>' }) + '</p>',
      '  <ul class="points">',
      '    <li>' + esc(T('月供、免费水、付费水、火量、抽卡一起算')) + '</li>',
      '    <li>' + esc(T('一屏一个问题，点选后自动下一步')) + '</li>',
      '    <li>' + esc(T('示例数据取自原表当前填法，随时可改')) + '</li>',
      '    <li>' + esc(T('数据只在本机计算，不上传')) + '</li>',
      '  </ul>',
      '</section>'
    ].join('');
  }

  // ---------------- step rendering ----------------
  function datePreviewText() {
    if (state.gap === 'unknown') return T('目标活动编号为「不知道」：日期按一年后估算，这里不用填日期。');
    var b = engine.parseISODate(state.baseDate);
    var e = engine.parseISODate(state.eventDate);
    if (b === null || e === null) return '';
    if (e < b) return T('活动日期不能早于基准日。');
    var p = engine.period(b, e);
    var n = engine.birthdaysBetween(b, e).length;
    return T('距活动开始 {days} 天 · {weeks} 周 · {months} 个月 · 期间生日 {n} 个', {
      days: fmt(p.days), weeks: p.weeks, months: p.months, n: n
    });
  }
  function updatePreview() {
    var el = document.getElementById('datePreview');
    if (el) el.textContent = datePreviewText();
  }
  function dateBody() {
    var open = state.baseDate && state.baseDate !== engine.TODAY_ISO ? ' open' : '';
    var unknownTarget = state.gap === 'unknown';
    return [
      '<div class="date-wrap">',
      '  <label class="field">',
      '    <span class="field-label">' + esc(T('活动开始日期')) + '</span>',
      '    <input class="dateInput" type="date" data-key="eventDate" value="' + esc(state.eventDate || '') + '"' + (unknownTarget ? ' disabled' : '') + '>',
      '  </label>',
      '  <p class="preview" id="datePreview">' + esc(datePreviewText()) + '</p>',
      unknownTarget
        ? '  <p class="tip">' + esc(T('目标活动编号已选「不知道」，日期按一年后估算。')) + ' <button class="linkbtn" type="button" data-action="clearGapUnknown">' + esc(T('改回填写活动编号')) + '</button></p>'
        : '  <p class="date-helper"><button class="easy-choice" type="button" data-action="dateOneYear">' + esc(T('不知道日期？直接填一年后')) + '</button></p>',
      '  <details class="more"' + open + '>',
      '    <summary>' + esc(T('计算基准日（默认今天）')) + '</summary>',
      '    <label class="field">',
      '      <span class="field-label">' + esc(T('从哪天开始算')) + '</span>',
      '      <input class="dateInput" type="date" data-key="baseDate" value="' + esc(state.baseDate || '') + '">',
      '    </label>',
      '    <p class="field-note">' + esc(T('想按以前某一天复现规划时改这里；生日礼包也按这个区间数。')) + '</p>',
      '  </details>',
      botNote(),
      '</div>'
    ].join('');
  }
  function numberBody(st) {
    var help = '';
    if (st.key === 'needFire') {
      var link = '<a href="https://web.resona.cn/tools/pt-calculator" target="_blank" rel="noopener">' + esc(T('resona 的 pt-calculator')) + '</a>';
      help = '<details class="more"><summary>' + esc(T('不会算火？')) + '</summary>' +
        '<p class="field-note">' + T('当期已经组好卡：先在 {link} 算好一把多人的 pt，再用「榜线 ÷ 每把 pt × 火量」估算。其他情况按义诊结果或全程火估。', { link: link }) + '</p></details>';
      if (state.gap === 'unknown') help += '<p class="tip">' + esc(T('目标活动编号选了「不知道」时，这里可以填 0，只看攒水和抽卡。')) + '</p>';
    }
    var unknownGap = st.key === 'gap' && state.gap === 'unknown';
    var value = unknownGap ? '' : fmtInput(state[st.key]);
    var placeholder = unknownGap ? T('不知道') : '0';
    if (st.key === 'gap') {
      help += '<div class="options gap-options">' +
        '<button type="button" class="option option-easy' + (unknownGap ? ' selected' : '') + '" role="radio" aria-checked="' + (unknownGap ? 'true' : 'false') + '" data-action="gapUnknown">' +
        '<span class="option-text"><span class="option-label">' + esc(T('不知道目标活动编号')) + '</span>' +
        '<span class="option-note">' + esc(T('跳过编号；日期按一年后估算，活动间隔相关收益不计')) + '</span></span>' +
        '<span class="option-mark" aria-hidden="true">✓</span></button>' +
        '</div>' + botNote();
    }
    return '<label class="bigfield">' +
      '<input class="num" type="text" inputmode="numeric" autocomplete="off" data-key="' + st.key + '" value="' + esc(value) + '" placeholder="' + esc(placeholder) + '" aria-label="' + esc(st.title) + '">' +
      '<span class="suffix">' + esc(st.suffix) + '</span></label>' + help;
  }
  function groupBody(st) {
    return '<div class="field-list">' + st.fields.map(function (f) {
      return '<label class="field-row">' +
        '<span class="field-main"><span class="field-label">' + esc(f.label) + '</span>' +
        (f.note ? '<span class="field-note">' + esc(f.note) + '</span>' : '') + '</span>' +
        '<span class="field-control"><input class="num" type="text" inputmode="numeric" autocomplete="off" data-key="' + f.key + '" value="' + esc(fmtInput(state[f.key])) + '" placeholder="0" aria-label="' + esc(f.label) + '">' +
        '<span class="suffix">' + esc(f.suffix) + '</span></span></label>';
    }).join('') + '</div>';
  }
  function choiceBody(st) {
    var selected = state.choices[st.catKey];
    return '<div class="options" role="radiogroup" aria-label="' + esc(st.title) + '">' + st.options.map(function (o) {
      var on = selected === o.id;
      return '<button type="button" class="option' + (on ? ' selected' : '') + '" role="radio" aria-checked="' + on + '" data-choice="' + st.catKey + ':' + o.id + '">' +
        '<span class="option-text"><span class="option-label">' + esc(o.label) + '</span><span class="option-note">' + esc(o.note) + '</span></span>' +
        '<span class="option-mark" aria-hidden="true">✓</span></button>';
    }).join('') + '</div><p class="tip">' + esc(T('点选后自动进入下一步。')) + '</p>';
  }
  function renderStep() {
    var st = STEPS[stepIndex];
    var hintText = st.hint;
    if (st.type === 'date' && state.gap === 'unknown') hintText = T('目标活动编号选了「不知道」：日期不参与计算，会按基准日一年后估算。');
    var easyText = (st.type === 'date' && state.gap === 'unknown') ? '' : (st.easy || '');
    var body = '';
    if (st.type === 'date') body = dateBody();
    else if (st.type === 'number') body = numberBody(st);
    else if (st.type === 'group') body = groupBody(st);
    else body = choiceBody(st);
    var skip = (st.type === 'choice' && stepIndex === MONTHLY_START)
      ? '<p class="easy-row"><button class="easy-choice" type="button" data-action="skipMonthly">' + esc(T('月供都按不买，直接看结果')) + '</button></p>' : '';
    var nextLabel = stepIndex === STEPS.length - 1 ? T('看结果') : T('下一步');
    main.innerHTML = [
      '<section class="screen panel">',
      '  <p class="eyebrow">' + esc(st.section) + '</p>',
      '  <h1 class="question">' + esc(st.title) + '</h1>',
      '  <p class="hint">' + esc(hintText) + '</p>',
      (easyText ? '  <p class="easy-tip">' + esc(easyText) + '</p>' : ''),
      body,
      skip,
      '  <p class="error" id="stepError" role="alert"' + (errorMsg ? '' : ' hidden') + '>' + esc(errorMsg) + '</p>',
      '  <div class="actions">',
      '    <button class="btn btn-ghost" type="button" data-action="back"' + (stepIndex === 0 ? ' disabled' : '') + '>' + esc(T('上一步')) + '</button>',
      '    <button class="btn btn-primary" type="button" data-action="next">' + esc(nextLabel) + '</button>',
      '  </div>',
      (lastResult ? '  <p class="resume"><button class="easy-choice" type="button" data-action="showResult">' + esc(T('改完了，直接看结果 →')) + '</button></p>' : ''),
      '</section>'
    ].join('');
  }

  // ---------------- validation ----------------
  function intOrBlank(raw) {
    if (raw === '' || raw === undefined || raw === null) return { blank: true };
    if (!/^\d+$/.test(String(raw))) return { bad: true };
    var n = parseInt(raw, 10);
    if (!isFinite(n) || n < 0) return { bad: true };
    return { n: n };
  }
  function validateStep(i) {
    var st = STEPS[i];
    if (st.type === 'date') {
      var b = engine.parseISODate(state.baseDate);
      if (b === null) return T('计算基准日格式不对。');
      if (state.gap === 'unknown') return '';
      var e = engine.parseISODate(state.eventDate);
      if (e === null) return T('请选择目标活动开始日期。');
      if (e < b) return T('活动日期不能早于计算基准日。');
      return '';
    }
    if (st.type === 'number') {
      if (st.key === 'gap' && state.gap === 'unknown') return '';
      var r = intOrBlank(state[st.key]);
      if (r.blank) return T('请填写{label}。', { label: T(st.key === 'gap' ? '活动间隔' : '活动所需火量') });
      if (r.bad) return T('只能填 0 或正整数。');
      return '';
    }
    if (st.type === 'group') {
      for (var j = 0; j < st.fields.length; j++) {
        var f = st.fields[j];
        var rr = intOrBlank(state[f.key]);
        if (rr.bad) return T('{label}只能填 0 或正整数。', { label: f.label });
      }
      return '';
    }
    return '';
  }

  // ---------------- navigation ----------------
  function goStep(i) {
    cancelAdvance();
    stepIndex = i;
    errorMsg = '';
    screen = 'step';
    renderStep();
    setChrome();
    scrollTopNow();
  }
  function goNext(fromChoice) {
    if (screen !== 'step') return;
    if (!fromChoice) {
      var err = validateStep(stepIndex);
      if (err) {
        errorMsg = err;
        renderStep();
        setChrome();
        return;
      }
    }
    errorMsg = '';
    if (stepIndex >= STEPS.length - 1) {
      showResult();
      return;
    }
    stepIndex += 1;
    renderStep();
    setChrome();
    scrollTopNow();
  }
  function goHome() {
    cancelAdvance();
    screen = 'home';
    errorMsg = '';
    renderHome();
    setChrome();
    scrollTopNow();
  }
  function startBlank() {
    cancelAdvance();
    lastResult = null;
    state = engine.clone(engine.BLANK_STATE);
    state.baseDate = engine.TODAY_ISO;
    stepIndex = 0;
    errorMsg = '';
    screen = 'step';
    renderStep();
    setChrome();
    scrollTopNow();
  }
  function showResult() {
    var res = engine.calc(state);
    if (!res.ok) {
      var bad = null;
      for (var bi = 0; bi < STEPS.length; bi++) {
        var be = validateStep(bi);
        if (be) { bad = { i: bi, err: be }; break; }
      }
      if (bad) {
        stepIndex = bad.i;
        errorMsg = bad.err;
        screen = 'step';
        renderStep();
        setChrome();
        scrollTopNow();
        showToast(bad.err);
        return;
      }
      errorMsg = T('填写有误，请检查。');
      showToast(errorMsg);
      screen = 'step';
      renderStep();
      setChrome();
      return;
    }
    lastResult = res;
    errorMsg = '';
    screen = 'result';
    renderResult();
    setChrome();
    scrollTopNow();
  }

  // ---------------- result ----------------
  function verdictOf(r) {
    var fireOK = r.checks.fireOK;
    var topUp = r.paid.extraTopUp;
    if (topUp > 0) {
      var subTop;
      if (r.free.short > 0) {
        subTop = (fireOK ? T('火够；') : T('火还差 {n} 火；', { n: fmt(r.fire.short) })) +
          T('免费水缺口 {n} 用付费水补完，还差 {m} 付费水。', { n: fmt(r.free.short), m: fmt(topUp) });
      } else {
        subTop = (fireOK ? T('火够；') : T('火还差 {n} 火；', { n: fmt(r.fire.short) })) +
          T('付费水支出超过余额，还差 {m} 付费水需要补氪。', { m: fmt(topUp) });
      }
      return {
        warn: true,
        headline: T('还需额外补氪 {n} 付费水', { n: fmt(topUp) }),
        sub: subTop
      };
    }
    if (!fireOK) {
      return {
        warn: true,
        headline: T('火不够，需要碎水 {n}', { n: fmt(r.fire.crystals) }),
        sub: r.free.short > 0
          ? T('免费水缺口 {n} 可以用付费水补，不用额外补氪。', { n: fmt(r.free.short) })
          : T('免费水够；按原表口径，按 10 水晶/火 折算。')
      };
    }
    if (r.free.short > 0) {
      return {
        warn: false,
        headline: T('不用额外补氪，用付费水补缺口'),
        sub: T('火够。抽卡后免费水差 {n}，用付费水补完还剩 {m} 付费水。', { n: fmt(r.free.short), m: fmt(r.paid.afterShort) })
      };
    }
    return {
      warn: false,
      headline: T('不用额外补氪，资源够用'),
      sub: T('火够，抽卡后免费水还剩 {n}。', { n: fmt(r.free.balance) })
    };
  }
  function kv(label, value, cls) {
    return '<div class="kv-row' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><span>' + value + '</span></div>';
  }
  function partsBlock(parts, signed) {
    var rows = parts.filter(function (p) { return p.value !== 0; });
    if (!rows.length) return '<p class="empty">' + esc(T('没有相关项目。')) + '</p>';
    return '<div class="parts">' + rows.map(function (p) {
      var v = fmt(p.value);
      if (p.value > 0 && signed) v = '+' + v;
      if (p.value < 0) v = '−' + fmt(Math.abs(p.value));
      return '<div class="parts-row"><span>' + esc(T(p.label)) + '</span><span' + (p.value < 0 ? ' class="neg"' : '') + '>' + v + '</span></div>';
    }).join('') + '</div>';
  }
  function renderResult() {
    var r = lastResult;
    if (!r || !r.ok) { goHome(); return; }
    var v = verdictOf(r);
    var bdayShort = r.birthdays.map(function (b) { return T(b.short); });
    var metaText = T('{base} → {event} · {months} 个月 / {weeks} 周 / {days} 天', {
      base: r.inputs.baseDate, event: r.inputs.eventDate,
      months: r.period.months, weeks: r.period.weeks, days: r.period.days
    }) + (r.inputs.gapUnknown ? T(' · 目标活动编号：不知道（按一年后估算）') : '');
    var extraNotes = [];
    if (r.inputs.gapUnknown) extraNotes.push(T('目标活动编号选了「不知道」：日期按一年后估算，活动间隔相关收益未计。'));
    if (!r.inputs.badgeWeekly) extraNotes.push(T('闪耀徽章兑换所按「否」处理：每周兑换所 500 免费水、10 火/周均未计。'));

    var stats = [
      '<div class="stats">',
      '  <div class="stat' + (r.fire.short > 0 ? ' warn' : '') + '">',
      '    <span class="stat-label">' + esc(T('活动开始火量')) + '</span>',
      '    <span class="stat-value">' + fmt(r.fire.start) + '</span>',
      '    <span class="stat-note">' + esc(T('需求 {need} · {gap}', {
        need: fmt(r.fire.need),
        gap: r.fire.short > 0 ? T('还差 {n}', { n: fmt(r.fire.short) }) : T('余 {n}', { n: fmt(r.fire.left) })
      })) + '</span>',
      '  </div>',
      '  <div class="stat' + (r.free.short > 0 ? ' warn' : '') + '">',
      '    <span class="stat-label">' + esc(T('抽卡后免费水')) + '</span>',
      '    <span class="stat-value">' + fmtSigned(r.free.balance) + '</span>',
      '    <span class="stat-note">' + esc(r.free.short > 0 ? T('缺口 {n}，用付费水补', { n: fmt(r.free.short) }) : T('够用')) + '</span>',
      '  </div>',
      '  <div class="stat' + (r.paid.extraTopUp > 0 ? ' warn' : '') + '">',
      '    <span class="stat-label">' + esc(T('付费水余额')) + '</span>',
      '    <span class="stat-value">' + fmtSigned(r.paid.balance) + '</span>',
      '    <span class="stat-note">' + esc(r.paid.extraTopUp > 0 ? T('还需额外补 {n}', { n: fmt(r.paid.extraTopUp) }) : (r.free.short > 0 ? T('补完缺口后剩 {n}', { n: fmt(r.paid.afterShort) }) : T('可自由支配'))) + '</span>',
      '  </div>',
      '  <div class="stat">',
      '    <span class="stat-label">' + esc(T('养号花费')) + '</span>',
      '    <span class="stat-value">' + T('{n} 元', { n: fmt(r.spend.total) }) + '</span>',
      '    <span class="stat-note">' + esc(T('月供 + 礼包')) + '</span>',
      '  </div>',
      '</div>'
    ].join('');

    function foldCard(title, total, totalWarn, body) {
      return [
        '<details class="card fold">',
        '  <summary><span class="fold-title">' + title + '</span><span class="fold-right"><span class="card-total' + (totalWarn ? ' warn' : '') + '">' + total + '</span><span class="chev" aria-hidden="true">›</span></span></summary>',
        '  <div class="fold-body">' + body + '</div>',
        '</details>'
      ].join('');
    }
    var fireCard = foldCard(esc(T('火量')), T('{n} 火', { n: fmt(r.fire.start) }), r.fire.short > 0, [
      '  <div class="kv">',
      kv(esc(T('号上当前火量')), fmt(r.fire.current)),
      kv(esc(T('到活动开始可肝')), fmt(r.fire.grind)),
      kv(esc(T('官网火罐包')), fmt(r.fire.webFire)),
      kv(esc(T('火罐礼包')), T('{n} 包 × 200 = {m}', { n: r.fire.packs, m: fmt(r.fire.packFire) })),
      kv(esc(T('活动开始时预计')), fmt(r.fire.start), 'sum'),
      kv(esc(T('活动所需')), fmt(r.fire.need)),
      kv(esc(T('剩余 / 缺口')), esc(r.fire.short > 0 ? T('差 {n}', { n: fmt(r.fire.short) }) : T('余 {n}', { n: fmt(r.fire.left) })), r.fire.short > 0 ? 'warn' : ''),
      kv(esc(T('需要碎水（10 水晶/火）')), fmt(r.fire.crystals), r.fire.crystals > 0 ? 'warn' : ''),
      '  </div>',
      '  <details class="sub"><summary>' + esc(T('可肝火来源')) + '</summary>' + partsBlock(r.fire.parts) + '</details>'
    ].join(''));

    var pullCard = foldCard(esc(T('抽卡 & 免费水')), T('{n} 水', { n: fmtSigned(r.free.balance) }), r.free.short > 0, [
      '  <div class="kv">',
      kv(esc(T('计划抽数')), esc(T('{n} 抽（{m} 井）', { n: fmt(r.pulls.planned), m: r.pulls.wells }))),
      kv(esc(T('绿抽')), esc(T('{n} 张（现有 {a} + 可获 {b}）', { n: fmt(r.pulls.greenTotal), a: fmt(r.pulls.greenCurrent), b: fmt(r.pulls.greenEarned) }))),
      kv(esc(T('粉票抵扣')), esc(T('{n} 张 = {m} 抽', { n: fmt(r.pulls.pinkTickets), m: fmt(r.pulls.pinkPulls) }))),
      kv(esc(T('付费十抽抵扣')), esc(T('{n} 抽', { n: fmt(r.pulls.paid10Bonus) }))),
      kv(esc(T('仍需硬抽')), esc(T('{n} 抽', { n: fmt(r.pulls.remaining) }))),
      kv(esc(T('抽卡消耗免费水')), fmt(r.pulls.cost)),
      kv(esc(T('剩余绿抽')), fmt(r.pulls.greenLeft)),
      kv(esc(T('当前免费水')), fmt(r.free.current), 'sum'),
      kv(esc(T('到活动可获得免费水')), fmt(r.free.gain)),
      kv(esc(T('碎水消耗（水晶）')), fmt(r.fire.crystals)),
      kv(esc(T('抽卡后免费水结余')), fmtSigned(r.free.balance), 'sum' + (r.free.short > 0 ? ' warn' : '')),
      '  </div>',
      '  <details class="sub"><summary>' + esc(T('免费水来源')) + '</summary>' + partsBlock(r.free.parts) + '</details>'
    ].join(''));

    var paidCard = foldCard(esc(T('付费水')), T('{n} 水', { n: fmtSigned(r.paid.balance) }), r.paid.extraTopUp > 0, [
      '  <div class="kv">',
      kv(esc(T('当前付费水')), fmt(r.paid.current)),
      kv(esc(T('月供净收入 / 支出')), fmtSigned(r.paid.net)),
      kv(esc(T('付费水余额')), fmtSigned(r.paid.balance), 'sum'),
      kv(esc(T('用付费水补免费水缺口')), r.paid.usedForShort > 0 ? '−' + fmt(r.paid.usedForShort) : '0'),
      kv(esc(T('补完后付费水余额')), fmt(r.paid.afterShort)),
      kv(esc(T('还需额外补氪付费水')), fmt(r.paid.extraTopUp), r.paid.extraTopUp > 0 ? 'warn' : ''),
      '  </div>',
      '  <details class="sub"><summary>' + esc(T('付费水收支')) + '</summary>' + partsBlock(r.paid.parts, true) + '</details>'
    ].join(''));

    var spendRows = r.spend.parts.filter(function (p) { return p.value !== 0; }).map(function (p) {
      return kv(esc(T(p.label)), esc(T('{n} 元', { n: fmt(p.value) })));
    }).join('');
    var spendCard = foldCard(esc(T('养号花费')), T('{n} 元', { n: fmt(r.spend.total) }), false, [
      '  <div class="kv">',
      spendRows || kv(esc(T('月供 / 礼包')), esc(T('{n} 元', { n: 0 }))),
      kv(esc(T('合计')), esc(T('{n} 元', { n: fmt(r.spend.total) })), 'sum'),
      '  </div>',
      '  <p class="fine">' + esc(T('只算月供和礼包，不含额外补氪的付费水（按实际买的付费水礼包另算）。')) + '</p>'
    ].join(''));

    main.innerHTML = [
      '<section class="screen result">',
      '  <p class="eyebrow">' + esc(T('结果')) + '</p>',
      '  <h1 class="verdict' + (v.warn ? ' warn' : '') + '">' + esc(v.headline) + '</h1>',
      '  <p class="meta">' + esc(metaText) + '</p>',
      '  <p class="lede small">' + esc(v.sub) + '</p>',
      '  <div class="quicklinks">',
      '    <button class="linkbtn" type="button" data-goto="0">' + esc(T('改活动')) + '</button>',
      '    <button class="linkbtn" type="button" data-goto="' + CARD_RES_STEP + '">' + esc(T('改账号资源')) + '</button>',
      '    <button class="linkbtn" type="button" data-goto="' + MONTHLY_START + '">' + esc(T('改月供')) + '</button>',
      '  </div>',
      stats,
      fireCard,
      pullCard,
      paidCard,
      spendCard,
      '  <p class="note-line">' + esc(T('期间生日 {n} 个', { n: r.birthdays.length })) + (bdayShort.length ? esc(T('：{list}', { list: bdayShort.join(T('、')) })) : '') + '</p>',
      (extraNotes.length ? '  <p class="note-line">' + esc(extraNotes.join(' ')) + '</p>' : ''),
      '  <div class="actions result-actions">',
      '    <button class="btn btn-ghost" type="button" data-action="home">' + esc(T('重新开始')) + '</button>',
      '    <button class="btn btn-primary" type="button" data-action="copy">' + esc(T('复制结果')) + '</button>',
      '  </div>',
      '</section>'
    ].join('');
  }

  function resultText() {
    var r = lastResult;
    if (!r || !r.ok) return '';
    var v = verdictOf(r);
    var lines = [];
    lines.push(T('PJSK 冲榜资源规划（{base} → {event}）', { base: r.inputs.baseDate, event: r.inputs.eventDate }));
    lines.push(v.headline);
    lines.push(v.sub);
    lines.push(T('活动开始火量：{start}（需求 {need}，{gap}）', {
      start: fmt(r.fire.start), need: fmt(r.fire.need),
      gap: r.fire.short > 0 ? T('差 {n}', { n: fmt(r.fire.short) }) : T('余 {n}', { n: fmt(r.fire.left) })
    }));
    lines.push(T('抽卡后免费水：{n}{short}', {
      n: fmtSigned(r.free.balance),
      short: r.free.short > 0 ? T('（缺口 {n}）', { n: fmt(r.free.short) }) : ''
    }));
    lines.push(T('付费水余额：{bal}；补完缺口后 {after}；还需额外补氪 {topUp}', {
      bal: fmtSigned(r.paid.balance), after: fmt(r.paid.afterShort), topUp: fmt(r.paid.extraTopUp)
    }));
    lines.push(T('养号花费：{n} 元', { n: fmt(r.spend.total) }));
    lines.push(T('抽卡 {planned} 抽：绿抽 {green} 张、粉票 {pink} 张、付费十抽 +{bonus}，仍需 {remaining} 抽 = {cost} 免费水', {
      planned: fmt(r.pulls.planned), green: fmt(r.pulls.greenTotal), pink: fmt(r.pulls.pinkTickets),
      bonus: fmt(r.pulls.paid10Bonus), remaining: fmt(r.pulls.remaining), cost: fmt(r.pulls.cost)
    }));
    lines.push(T('免费水：当前 {current} + 可获得 {gain} − 抽卡 {cost} − 碎水 {crystals} = {balance}', {
      current: fmt(r.free.current), gain: fmt(r.free.gain), cost: fmt(r.pulls.cost),
      crystals: fmt(r.fire.crystals), balance: fmtSigned(r.free.balance)
    }));
    lines.push(T('期间生日 {n} 个', { n: r.birthdays.length }) + (r.birthdays.length ? T('：{list}', { list: r.birthdays.map(function (b) { return T(b.short); }).join(T('、')) }) : ''));
    if (r.inputs.gapUnknown) lines.push(T('目标活动编号选了「不知道」：日期按一年后估算，活动间隔相关收益未计。'));
    if (!r.inputs.badgeWeekly) lines.push(T('闪耀徽章兑换所按「否」处理：每周兑换所 500 免费水、10 火/周均未计。'));
    return lines.join('\n');
  }
  function copyFallback(text) {
    var old = document.getElementById('copyOverlay');
    if (old) old.remove();
    var wrap = document.createElement('div');
    wrap.id = 'copyOverlay';
    wrap.className = 'copy-overlay';
    wrap.innerHTML = '<div class="copy-box" role="dialog" aria-modal="true" aria-label="' + esc(T('复制结果')) + '">' +
      '<p class="copy-title">' + esc(T('自动复制没成功，长按 / 全选下面这段再复制：')) + '</p>' +
      '<textarea class="copy-area" readonly></textarea>' +
      '<div class="copy-actions"><button class="btn btn-primary" type="button" data-action="closeCopy">' + esc(T('好了')) + '</button></div>' +
      '</div>';
    document.body.appendChild(wrap);
    var ta = wrap.querySelector('textarea');
    ta.value = text;
    setTimeout(function () { ta.focus(); ta.select(); }, 30);
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap || e.target.closest('[data-action="closeCopy"]')) wrap.remove();
    });
    wrap.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') wrap.remove();
    });
  }
  function copyResult() {
    var text = resultText();
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { showToast(T('已复制结果')); }, function () { copyFallback(text); });
    } else {
      copyFallback(text);
    }
  }

  // ---------------- language ----------------
  function applyLanguage(next) {
    if (!I18N) return;
    cancelAdvance();
    lang = next || 'zh-CN';
    document.documentElement.lang = I18N.htmlLangOf(lang);
    I18N.saveLang(lang);
    if (langSelect) {
      langSelect.value = lang;
      langSelect.setAttribute('aria-label', T('语言'));
    }
    I18N.applyStatic(lang);
    try {
      document.dispatchEvent(new CustomEvent('pjsk-langchange', { detail: lang }));
    } catch (e) { /* ignore */ }
    buildSteps();
    errorMsg = '';
    if (screen === 'home') renderHome();
    else if (screen === 'result') renderResult();
    else renderStep();
    setChrome();
  }
  function fillLangOptions() {
    if (!langSelect || !I18N) {
      if (langSelect) langSelect.hidden = true;
      return;
    }
    langSelect.innerHTML = I18N.LANGS.map(function (l) {
      return '<option value="' + esc(l.id) + '">' + esc(l.label) + '</option>';
    }).join('');
    langSelect.value = lang;
    langSelect.setAttribute('aria-label', T('语言'));
    langSelect.addEventListener('change', function () {
      applyLanguage(langSelect.value);
    });
  }

  // ---------------- events ----------------
  document.addEventListener('click', function (e) {
    var t = e.target;
    var choiceEl = t.closest('[data-choice]');
    if (choiceEl) {
      if (advanceTimer || Date.now() < lockUntil) return;
      var parts = choiceEl.dataset.choice.split(':');
      state.choices[parts[0]] = parts[1];
      errorMsg = '';
      renderStep();
      cancelAdvance();
      advanceTimer = setTimeout(function () {
        advanceTimer = null;
        lockUntil = Date.now() + 220;
        if (screen === 'step') goNext(true);
      }, 170);
      return;
    }
    var gotoEl = t.closest('[data-goto]');
    if (gotoEl) {
      var gi = parseInt(gotoEl.dataset.goto, 10);
      if (!isNaN(gi) && STEPS[gi]) goStep(gi);
      return;
    }
    var actEl = t.closest('[data-action]');
    if (!actEl) return;
    var act = actEl.dataset.action;
    if (act === 'startBlank' || act === 'clear') startBlank();
    else if (act === 'startSample') {
      cancelAdvance();
      state = engine.clone(engine.SHEET_SAMPLE);
      state.baseDate = engine.TODAY_ISO;
      showResult();
    }
    else if (act === 'home') goHome();
    else if (act === 'back') {
      cancelAdvance();
      if (stepIndex > 0) goStep(stepIndex - 1); else scrollTopNow();
    }
    else if (act === 'next') { cancelAdvance(); goNext(false); }
    else if (act === 'showResult') { cancelAdvance(); showResult(); }
    else if (act === 'skipMonthly') {
      cancelAdvance();
      state.choices = engine.clone(engine.NONE_CHOICES);
      showResult();
    }
    else if (act === 'dateOneYear') {
      cancelAdvance();
      var oneYear = oneYearLaterISO();
      if (oneYear) {
        state.eventDate = oneYear;
        errorMsg = '';
        renderStep();
        setChrome();
      }
    }
    else if (act === 'gapUnknown') {
      cancelAdvance();
      if (advanceTimer || Date.now() < lockUntil) return;
      state.gap = 'unknown';
      errorMsg = '';
      renderStep();
      setChrome();
      advanceTimer = setTimeout(function () {
        advanceTimer = null;
        lockUntil = Date.now() + 220;
        if (screen === 'step') goNext(true);
      }, 170);
    }
    else if (act === 'clearGapUnknown') {
      cancelAdvance();
      state.gap = '';
      errorMsg = '';
      renderStep();
      setChrome();
    }
    else if (act === 'copy') copyResult();
  });

  main.addEventListener('input', function (e) {
    var el = e.target.closest('[data-key]');
    if (!el) return;
    var key = el.dataset.key;
    if (el.classList.contains('num')) {
      var digits = el.value.replace(/[^\d]/g, '');
      if (el.value !== digits) el.value = digits;
      state[key] = digits === '' ? '' : String(parseInt(digits, 10));
      if (key === 'gap') syncGapUnknownUI();
    } else if (el.type === 'date') {
      state[key] = el.value;
      updatePreview();
    }
    clearError();
  });
  main.addEventListener('change', function (e) {
    var el = e.target.closest('input[type="date"][data-key]');
    if (!el) return;
    state[el.dataset.key] = el.value;
    updatePreview();
    clearError();
  });
  main.addEventListener('focusin', function (e) {
    var el = e.target.closest('input.num');
    if (el) el.value = el.value.replace(/,/g, '');
  });
  main.addEventListener('focusout', function (e) {
    var el = e.target.closest('input.num');
    if (!el) return;
    var key = el.dataset.key;
    var digits = el.value.replace(/[^\d]/g, '');
    if (digits === '') {
      if (key === 'gap' || key === 'needFire') {
        state[key] = '';
        el.value = '';
      } else {
        state[key] = '0';
        el.value = '0';
      }
    } else {
      var n = parseInt(digits, 10);
      state[key] = String(n);
      el.value = fmt(n);
    }
    if (key === 'gap') syncGapUnknownUI();
    updatePreview();
  });
  main.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target.matches('input')) return;
    e.preventDefault();
    if (e.target.matches('input.num')) e.target.blur();
    cancelAdvance();
    goNext(false);
  });

  // ---------------- init ----------------
  fillLangOptions();
  buildSteps();
  TOTAL = STEPS.length + 1;
  if (I18N) I18N.applyStatic(lang);
  document.documentElement.lang = I18N ? I18N.htmlLangOf(lang) : 'zh-CN';
  renderHome();
  setChrome();
})();
