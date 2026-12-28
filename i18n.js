/* PJSK 冲榜资源规划 · 界面多语言（轻量，无依赖）
 * 翻译字典放在 i18n/<语言>.js，按「中文原文」为 key；缺词条时回退中文。
 * 支持：简体中文（原文）、繁體中文、日本語、English、한국어。
 */
(function (root) {
  'use strict';

  var DICTS = root.PJSK_I18N_DICTS || {};
  var STORAGE_KEY = 'pjsk-plan-lang';
  var LANGS = [
    { id: 'zh-CN', label: '简体中文', locale: 'zh-CN', htmlLang: 'zh-CN' },
    { id: 'zh-TW', label: '繁體中文', locale: 'zh-TW', htmlLang: 'zh-TW' },
    { id: 'ja', label: '日本語', locale: 'ja-JP', htmlLang: 'ja' },
    { id: 'en', label: 'English', locale: 'en-US', htmlLang: 'en' },
    { id: 'ko', label: '한국어', locale: 'ko-KR', htmlLang: 'ko' }
  ];

  function hasLang(id) {
    for (var i = 0; i < LANGS.length; i++) if (LANGS[i].id === id) return true;
    return false;
  }
  function langMeta(id) {
    for (var i = 0; i < LANGS.length; i++) if (LANGS[i].id === id) return LANGS[i];
    return LANGS[0];
  }
  function localeOf(id) { return langMeta(id).locale; }
  function htmlLangOf(id) { return langMeta(id).htmlLang; }
  function translate(lang, key) {
    if (!lang || lang === 'zh-CN') return key;
    var d = DICTS[lang];
    if (d && Object.prototype.hasOwnProperty.call(d, key)) return d[key];
    return key;
  }
  function detectLang() {
    try {
      var saved = root.localStorage && root.localStorage.getItem(STORAGE_KEY);
      if (saved && hasLang(saved)) return saved;
    } catch (e) { /* ignore */ }
    var nav = (root.navigator && root.navigator.language) || 'zh-CN';
    if (/^zh/i.test(nav)) return /(tw|hk|mo|hant)/i.test(nav) ? 'zh-TW' : 'zh-CN';
    if (/^ja/i.test(nav)) return 'ja';
    if (/^ko/i.test(nav)) return 'ko';
    if (/^en/i.test(nav)) return 'en';
    return 'zh-CN';
  }
  function saveLang(lang) {
    try {
      if (!hasLang(lang)) return;
      if (root.localStorage) root.localStorage.setItem(STORAGE_KEY, lang);
    } catch (e) { /* ignore */ }
  }

  // 页面里带 data-i18n 的静态文字；第一次用中文原文当 key 缓存起来
  function applyStatic(lang) {
    var els = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!el.hasAttribute('data-i18n-src')) el.setAttribute('data-i18n-src', el.textContent.trim());
      el.textContent = translate(lang, el.getAttribute('data-i18n-src'));
    }
    var arias = document.querySelectorAll('[data-i18n-aria]');
    for (var j = 0; j < arias.length; j++) {
      var a = arias[j];
      a.setAttribute('aria-label', translate(lang, a.getAttribute('data-i18n-aria')));
    }
    var meta = document.querySelector('meta[name="description"]');
    if (meta) {
      if (!meta.hasAttribute('data-i18n-src')) meta.setAttribute('data-i18n-src', meta.getAttribute('content'));
      meta.setAttribute('content', translate(lang, meta.getAttribute('data-i18n-src')));
    }
  }

  root.PJSK_I18N = {
    LANGS: LANGS,
    translate: translate,
    detectLang: detectLang,
    saveLang: saveLang,
    applyStatic: applyStatic,
    localeOf: localeOf,
    htmlLangOf: htmlLangOf
  };
})(typeof window !== 'undefined' ? window : globalThis);
