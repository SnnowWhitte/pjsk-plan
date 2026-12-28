/* PJSK 规划小站 · 反馈组件
 * 每个页面（首页 / 任意步骤 / 结果页）右下角常驻「问题反馈」按钮。
 * 提交到 window.PJSK_FEEDBACK_ENDPOINT 指向的反馈服务（见 feedback-config.js）。
 * 这个文件不提交就把功能隐藏，不做任何事。
 */
(function () {
  'use strict';

  var endpoint = String(window.PJSK_FEEDBACK_ENDPOINT || '').replace(/\/+$/, '');
  if (!endpoint) return;

  var I18N = window.PJSK_I18N;
  var MAX_FILES = 5;
  var MAX_MB = 25;
  var MAX_TEXT = 5000;
  var ALLOWED_EXT = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'mp4', 'mov', 'm4v', 'webm'];

  function currentLang() {
    try {
      var saved = window.localStorage && window.localStorage.getItem('pjsk-plan-lang');
      if (saved) return saved;
    } catch (e) { /* ignore */ }
    return I18N ? I18N.detectLang() : 'zh-CN';
  }
  function T(s, vars) {
    var lang = currentLang();
    var out = I18N ? I18N.translate(lang, s) : s;
    if (vars) {
      out = out.replace(/\{(\w+)\}/g, function (m, k) {
        return vars[k] != null ? vars[k] : m;
      });
    }
    return out;
  }
  function extOf(name) {
    var m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }
  function sizeText(bytes) {
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  // ---------- DOM ----------
  var root = document.createElement('div');
  root.className = 'fb-root';
  root.innerHTML = [
    '<button class="fb-launcher" type="button" data-fb="open"></button>',
    '<div class="fb-overlay" hidden>',
    '  <div class="fb-panel" role="dialog" aria-modal="true">',
    '    <div class="fb-head"><h2 class="fb-title"></h2><button class="fb-close" type="button" data-fb="close" aria-label=""></button></div>',
    '    <p class="fb-context"></p>',
    '    <label class="fb-label fb-textlabel" for="fbText"></label>',
    '    <textarea id="fbText" class="fb-text" rows="4" maxlength="' + MAX_TEXT + '"></textarea>',
    '    <input class="fb-hp" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">',
    '    <p class="fb-label fb-filelabel"></p>',
    '    <div class="fb-filebar">',
    '      <button class="fb-pick" type="button" data-fb="pick"></button>',
    '      <input type="file" class="fb-file" accept="image/*,video/*" multiple hidden>',
    '      <span class="fb-filehint"></span>',
    '    </div>',
    '    <ul class="fb-files"></ul>',
    '    <label class="fb-label fb-contactlabel" for="fbContact"></label>',
    '    <input id="fbContact" class="fb-contact" type="text" maxlength="200" autocomplete="off">',
    '    <p class="fb-note"></p>',
    '    <p class="fb-error" role="alert" hidden></p>',
    '    <button class="fb-submit" type="button" data-fb="submit"></button>',
    '  </div>',
    '</div>'
  ].join('');
  document.body.appendChild(root);

  var launcher = root.querySelector('.fb-launcher');
  var overlay = root.querySelector('.fb-overlay');
  var panel = root.querySelector('.fb-panel');
  var titleEl = root.querySelector('.fb-title');
  var closeBtn = root.querySelector('.fb-close');
  var contextEl = root.querySelector('.fb-context');
  var textLabel = root.querySelector('.fb-textlabel');
  var textarea = root.querySelector('.fb-text');
  var hp = root.querySelector('.fb-hp');
  var fileLabel = root.querySelector('.fb-filelabel');
  var pickBtn = root.querySelector('.fb-pick');
  var fileInput = root.querySelector('.fb-file');
  var fileHint = root.querySelector('.fb-filehint');
  var fileList = root.querySelector('.fb-files');
  var contactLabel = root.querySelector('.fb-contactlabel');
  var contactInput = root.querySelector('.fb-contact');
  var noteEl = root.querySelector('.fb-note');
  var errorEl = root.querySelector('.fb-error');
  var submitBtn = root.querySelector('.fb-submit');

  var isOpen = false;
  var busy = false;
  var files = [];
  var successTimer = null;

  function applyTexts() {
    launcher.textContent = T('问题反馈');
    titleEl.textContent = T('问题反馈');
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', T('关闭'));
    textLabel.textContent = T('问题出在哪？');
    textarea.placeholder = T('把看到的问题写在这里，越具体越好');
    fileLabel.textContent = T('添加图片 / 录屏（可选）');
    pickBtn.textContent = T('选择图片或录屏');
    fileHint.textContent = T('支持 jpg / png / gif / webp / mp4 / mov / webm；单个不超过 {mb} MB，最多 {n} 个。', { mb: MAX_MB, n: MAX_FILES });
    contactLabel.textContent = T('联系方式（可选）');
    contactInput.placeholder = T('QQ / 邮箱，方便我们追问');
    noteEl.textContent = T('反馈只会发给网站维护者，不会公开显示。');
    submitBtn.textContent = busy ? T('正在提交…') : T('提交反馈');
    hp.placeholder = T('请勿填写');
    updateContext();
    renderFiles();
  }

  function contextInfo() {
    var stepEl = document.getElementById('stepCount');
    var qEl = document.querySelector('#main .question');
    if (qEl) {
      var stepText = stepEl && !stepEl.hidden ? String(stepEl.textContent || '').trim() : '';
      var n = stepText.split('/')[0].trim();
      var q = qEl.textContent.trim();
      return {
        page: 'step',
        step: stepText,
        question: q,
        label: T('第 {n} 步：{question}', { n: n || '?', question: q })
      };
    }
    if (document.querySelector('#main .result')) {
      return { page: 'result', step: '', question: '', label: T('结果页') };
    }
    return { page: 'home', step: '', question: '', label: T('首页') };
  }
  function updateContext() {
    contextEl.textContent = T('当前位置：{where}', { where: contextInfo().label });
  }

  function showError(msg) {
    errorEl.classList.remove('ok');
    errorEl.textContent = msg;
    errorEl.hidden = false;
  }
  function showOk(msg) {
    errorEl.classList.add('ok');
    errorEl.textContent = msg;
    errorEl.hidden = false;
  }
  function clearMsg() {
    errorEl.hidden = true;
    errorEl.textContent = '';
    errorEl.classList.remove('ok');
  }

  function renderFiles() {
    fileList.textContent = '';
    files.forEach(function (entry, idx) {
      var li = document.createElement('li');
      if (entry.previewUrl) {
        var img = document.createElement('img');
        img.className = 'fb-thumb';
        img.alt = '';
        img.src = entry.previewUrl;
        li.appendChild(img);
      }
      var name = document.createElement('span');
      name.className = 'fb-filename';
      name.textContent = entry.file.name + ' · ' + sizeText(entry.file.size);
      li.appendChild(name);
      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'fb-remove';
      rm.textContent = T('删除');
      rm.setAttribute('aria-label', T('删除') + ' ' + entry.file.name);
      rm.addEventListener('click', function () {
        if (entry.previewUrl) { try { URL.revokeObjectURL(entry.previewUrl); } catch (e) { /* ignore */ } }
        files.splice(idx, 1);
        renderFiles();
      });
      li.appendChild(rm);
      fileList.appendChild(li);
    });
  }

  function clearFiles() {
    files.forEach(function (entry) {
      if (entry.previewUrl) { try { URL.revokeObjectURL(entry.previewUrl); } catch (e) { /* ignore */ } }
    });
    files = [];
    renderFiles();
  }

  function addFiles(fileListObj) {
    clearMsg();
    var incoming = Array.prototype.slice.call(fileListObj || []);
    if (!incoming.length) return;
    var accepted = [];
    for (var i = 0; i < incoming.length; i++) {
      var file = incoming[i];
      var ext = extOf(file.name);
      var typeOk = (file.type && (file.type.indexOf('image/') === 0 || file.type.indexOf('video/') === 0));
      var extOk = ALLOWED_EXT.indexOf(ext) !== -1;
      if (!typeOk && !extOk) {
        showError(T('只支持图片或视频（jpg / png / gif / webp / mp4 / mov / webm）。'));
        return;
      }
      if (ALLOWED_EXT.indexOf(ext) === -1) {
        showError(T('只支持图片或视频（jpg / png / gif / webp / mp4 / mov / webm）。'));
        return;
      }
      if (file.size > MAX_MB * 1024 * 1024) {
        showError(T('{name} 太大了，单个文件不超过 {mb} MB。', { name: file.name, mb: MAX_MB }));
        return;
      }
      if (files.length + accepted.length >= MAX_FILES) {
        showError(T('最多上传 {n} 个文件。', { n: MAX_FILES }));
        return;
      }
      accepted.push(file);
    }
    accepted.forEach(function (file) {
      var entry = { file: file, previewUrl: '' };
      if (file.type && file.type.indexOf('image/') === 0) {
        try { entry.previewUrl = URL.createObjectURL(file); } catch (e) { entry.previewUrl = ''; }
      }
      files.push(entry);
    });
    renderFiles();
  }

  function setBusy(next) {
    busy = next;
    submitBtn.disabled = next;
    submitBtn.textContent = next ? T('正在提交…') : T('提交反馈');
  }

  function openPanel() {
    if (isOpen) return;
    isOpen = true;
    clearTimeout(successTimer);
    clearMsg();
    applyTexts();
    overlay.hidden = false;
    document.documentElement.classList.add('fb-open');
    if (window.innerWidth >= 640) setTimeout(function () { try { textarea.focus(); } catch (e) { /* ignore */ } }, 60);
  }
  function closePanel() {
    if (!isOpen) return;
    isOpen = false;
    overlay.hidden = true;
    document.documentElement.classList.remove('fb-open');
  }

  function resetForm() {
    textarea.value = '';
    contactInput.value = '';
    hp.value = '';
    clearFiles();
    clearMsg();
  }

  function submit() {
    if (busy) return;
    clearMsg();
    var text = textarea.value.trim();
    if (!text) {
      showError(T('请先写下问题所在。'));
      try { textarea.focus(); } catch (e) { /* ignore */ }
      return;
    }
    if (text.length > MAX_TEXT) {
      showError(T('内容太长了，请精简到 {n} 字以内。', { n: MAX_TEXT }));
      return;
    }
    var ctx = contextInfo();
    var fd = new FormData();
    fd.append('text', text);
    fd.append('contact', contactInput.value.trim());
    fd.append('page', ctx.page);
    fd.append('step', ctx.step || '');
    fd.append('question', ctx.question || '');
    fd.append('lang', currentLang());
    fd.append('url', window.location.origin + window.location.pathname);
    fd.append('website', hp.value);
    files.forEach(function (entry) { fd.append('files', entry.file, entry.file.name); });
    setBusy(true);
    fetch(endpoint + '/api/feedback', { method: 'POST', body: fd })
      .then(function (res) {
        return res.json().catch(function () { return { ok: false, error: 'HTTP ' + res.status }; })
          .then(function (data) {
            if (!res.ok || !data.ok) throw new Error(data.error || ('HTTP ' + res.status));
            return data;
          });
      })
      .then(function () {
        setBusy(false);
        resetForm();
        showOk(T('已提交，感谢反馈！'));
        successTimer = setTimeout(function () {
          if (isOpen) closePanel();
        }, 1600);
      })
      .catch(function (err) {
        setBusy(false);
        var msg = err && err.message ? String(err.message) : '';
        if (err && err.name === 'TypeError') {
          showError(T('提交失败，请检查网络后再试。'));
        } else {
          showError(T('提交失败：{detail}', { detail: msg || '?' }));
        }
      });
  }

  // ---------- events ----------
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-fb]');
    if (!t) return;
    var act = t.getAttribute('data-fb');
    if (act === 'open') openPanel();
    else if (act === 'close') closePanel();
    else if (act === 'pick') fileInput.click();
    else if (act === 'submit') submit();
  });
  overlay.addEventListener('mousedown', function (e) {
    if (e.target === overlay) closePanel();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen) closePanel();
  });
  fileInput.addEventListener('change', function () {
    addFiles(fileInput.files);
    fileInput.value = '';
  });
  document.addEventListener('pjsk-langchange', function () {
    applyTexts();
  });

  applyTexts();
})();
