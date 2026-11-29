(() => {
  'use strict';

  const entries = '.flux, .entry';
  const buttons = new WeakMap();
  let started = false;

  function settings() {
    try {
      const raw = document.getElementById('jsonVars');
      if (raw) {
        const config = JSON.parse(raw.textContent).extensions?.libretranslate;
        if (config) return config;
      }
    } catch (_) {
      // FreshRSS may not have populated the context yet.
    }
    return typeof context !== 'undefined' ? context?.extensions?.libretranslate : null;
  }

  function element(tag, className, label = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = label;
    return node;
  }

  function titleView(link, language) {
    const original = Array.from(link.childNodes);
    const author = link.querySelector(':scope > .author');
    return {
      text: original.filter(node => node !== author).map(node => node.textContent).join('').trim(),
      show(translation) {
        if (!translation) {
          link.replaceChildren(...original);
          return;
        }
        const label = element('span', 'ltja-title', translation);
        label.lang = language;
        link.replaceChildren(label);
        if (author) link.append(' ', author);
      },
    };
  }

  function mount(entry, config) {
    if (buttons.has(entry)) return;
    const row = entry.querySelector(':scope > .flux_header');
    const header = entry.querySelector(':scope > .flux_content > .content > header');
    const rowTitle = row?.querySelector('.title');
    const heading = header?.querySelector(':scope > .title');
    const part = config.part ?? 'title';
    const language = config.target ?? 'ja';
    const titles = [rowTitle, heading?.querySelector('a') || heading].filter(Boolean).map(link => titleView(link, language));
    const title = titles[0]?.text;
    if ((!rowTitle && !heading) || (part === 'title' && !title)) return;
    const button = element('button', 'as-link ltja-button', '翻訳');
    buttons.set(entry, button);
    const status = element('div', 'ltja-status');
    status.setAttribute('role', 'status');
    button.type = 'button';
    const date = rowTitle ? row.querySelector('.date') : header.querySelector('.subtitle .date');
    if (date) date.append(button);
    else (rowTitle || heading).after(button);
    (rowTitle ? row : header).after(status);

    let translations;
    let translatedBody;
    let body;
    let showingTranslation = false;
    function toggleTranslation() {
      showingTranslation = !showingTranslation;
      if (translations.article_title) {
        titles.forEach(title => title.show(showingTranslation ? translations.article_title : ''));
      }
      if (translatedBody) {
        body.hidden = showingTranslation;
        translatedBody.hidden = !showingTranslation;
      }
      button.textContent = showingTranslation ? (part === 'title' ? '原題に戻す' : '原文に戻す') : '翻訳';
    }

    button.addEventListener('keydown', (event) => {
      if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
    });
    button.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (button.disabled) return;
      if (translations) {
        toggleTranslation();
        return;
      }

      const fields = {};
      if (part !== 'body' && title) fields.article_title = title;
      if (part !== 'title') {
        body = entry.querySelector(':scope > .flux_content > .content > .text');
        if (!body) {
          status.textContent = '記事を開いて本文を読み込んでください。';
          return;
        }
        const text = (body.innerText || body.textContent).trim();
        if (text) fields.article_text = text;
      }
      const keys = Object.keys(fields);
      if (!keys.length) {
        status.textContent = '翻訳するテキストがありません。';
        return;
      }
      if (new TextEncoder().encode(Object.values(fields).join('')).length > 48000) {
        status.textContent = '翻訳するテキストが長すぎます（上限48KB）。';
        return;
      }
      button.disabled = true;
      status.textContent = '翻訳中…';
      try {
        const response = await fetch(config.endpoint, {
          method: 'POST',
          credentials: 'same-origin',
          headers: {'X-Requested-With': 'XMLHttpRequest'},
          body: new URLSearchParams({_csrf: config.csrf, ajax: '1', ...fields}),
        });
        const data = await response.json().catch(() => ({}));
        const results = keys.length === 1 ? [data.translation] : data.translations;
        if (!response.ok || !Array.isArray(results) || results.length !== keys.length ||
            !results.every(value => typeof value === 'string' && value.trim())) {
          throw new Error(data.error || (response.status === 403
            ? 'ページを再読み込みしてください。'
            : '翻訳に失敗しました。'));
        }
        translations = Object.fromEntries(keys.map((key, i) => [key, results[i]]));
        if (translations.article_text) {
          translatedBody = element('div', 'text ltja-body', translations.article_text);
          translatedBody.lang = language;
          translatedBody.dir = 'auto';
          body.after(translatedBody);
        }
        toggleTranslation();
        status.textContent = '';
      } catch (error) {
        status.textContent = error.message || '翻訳に失敗しました。';
      } finally {
        button.disabled = false;
      }
    });
  }

  function scan(root, config) {
    const entry = root.closest?.(entries);
    if (entry) mount(entry, config);
    root.querySelectorAll(entries).forEach((node) => mount(node, config));
  }

  function addShortcutSetting(shortcut) {
    const favorite = document.querySelector('form .form-group input#mark_favorite[name="shortcuts[mark_favorite]"]');
    if (!favorite) return;
    const group = element('div', 'form-group');
    const label = element('label', 'group-name', '記事を翻訳');
    const controls = element('div', 'group-controls');
    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'ltja-shortcut';
    input.name = 'shortcuts[libretranslate_japanese]';
    input.defaultValue = shortcut;
    input.setAttribute('list', 'keys');
    label.htmlFor = input.id;
    controls.append(input);
    group.append(label, controls);
    favorite.closest('.form-group').after(group);

    favorite.form.addEventListener('submit', (event) => {
      if (event.submitter?.name === 'load_default_shortcuts') return;
      const key = input.value.trim().toLowerCase();
      if (!key) return;
      const fields = favorite.form.querySelectorAll('input[list="keys"]');
      if (Array.from(fields).some(field => field !== input && field.value.trim().toLowerCase() === key)) {
        event.preventDefault();
        input.setCustomValidity('このキーは別の操作に割り当てられています。');
        input.reportValidity();
        input.setCustomValidity('');
      }
    });
  }

  function bindShortcut(shortcut) {
    const key = shortcut.trim().toLowerCase();
    if (!key) return;
    // FreshRSS handles its built-in shortcuts on document first.
    window.addEventListener('keydown', (event) => {
      if ((event.key === ' ' ? 'space' : event.key.toLowerCase()) !== key ||
          event.defaultPrevented || event.repeat || event.isComposing ||
          event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const target = event.target;
      if (target.isContentEditable || target.closest?.('input, textarea, select, [role="textbox"], [role="dialog"], dialog')) return;
      if ((key === 'enter' || key === 'space') && target.closest?.('a, button')) return;
      if (location.hash.startsWith('#dropdown-') || location.hash === '#slider') return;
      const button = buttons.get(document.querySelector('.flux.current, .entry.current'));
      if (!button || button.disabled) return;
      event.preventDefault();
      button.click();
    });
  }

  function start() {
    if (started || document.readyState === 'loading' || !document.body) return;
    const config = settings();
    if (!config?.csrf || !config.endpoint) return;
    started = true;
    addShortcutSetting(config.shortcut ?? '');
    bindShortcut(config.shortcut ?? '');
    scan(document, config);
    const root = document.getElementById('global') || document.body;
    new MutationObserver((records) => {
      records.forEach(({addedNodes}) => {
        addedNodes.forEach((node) => {
          if (node.nodeType === 1) scan(node, config);
        });
      });
    }).observe(root, {childList: true, subtree: true});
  }

  document.addEventListener('freshrss:globalContextLoaded', start);
  document.addEventListener('change', (event) => {
    const source = event.target;
    if (source.id !== 'ltja-source') return;
    const target = source.form.elements.namedItem('target');
    const allowed = source.selectedOptions[0]?.dataset.targets?.split(' ');
    for (const option of target.options) {
      option.disabled = allowed !== undefined && !allowed.includes(option.value);
    }
    if (target.selectedOptions[0]?.disabled) target.selectedIndex = -1;
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
