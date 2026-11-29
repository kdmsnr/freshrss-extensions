(() => {
  'use strict';

  const entries = '.flux, .entry';
  const bodies = '.flux_content .text, .entry-content, .entry_content, .text';
  const mounted = new WeakSet();
  let serial = 0;
  let started = false;

  function settings() {
    try {
      const raw = document.getElementById('jsonVars');
      if (raw) {
        const config = JSON.parse(raw.textContent).extensions?.libretranslateJapanese;
        if (config) return config;
      }
    } catch (_) {
      // FreshRSS may not have populated the context yet.
    }
    return typeof context !== 'undefined' ? context?.extensions?.libretranslateJapanese : null;
  }

  function element(tag, className, label = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = label;
    return node;
  }

  function mount(body, config) {
    if (mounted.has(body) || !body.closest(entries) || body.closest('.ltja-result')) return;
    if (!body.textContent.trim()) return;
    mounted.add(body);

    const controls = element('div', 'ltja-controls');
    const button = element('button', 'btn ltja-button', '翻訳');
    const status = element('span', 'ltja-status');
    const result = element('section', 'ltja-result');
    const title = element('strong', '', '日本語訳');
    const translation = element('div', 'ltja-text');
    status.setAttribute('role', 'status');
    result.id = 'ltja-result-' + (++serial);
    result.lang = 'ja';
    result.hidden = true;
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', result.id);
    controls.append(button, status);
    result.append(title, translation);
    // Read body.innerText on click, not at mount: collapsed entries may be hidden.
    body.before(controls);
    body.after(result);

    function show(visible) {
      result.hidden = !visible;
      button.textContent = visible ? '訳文を隠す' : '翻訳';
      button.setAttribute('aria-expanded', String(visible));
    }

    button.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (button.disabled) return;
      if (translation.textContent) {
        show(result.hidden);
        return;
      }

      const text = (body.innerText ?? body.textContent).trim();
      if (!text) {
        status.textContent = '翻訳できる本文がありません。';
        return;
      }
      if (new TextEncoder().encode(text).length > 48000) {
        status.textContent = '記事本文が長すぎます（上限48KB）。';
        return;
      }
      button.disabled = true;
      status.textContent = '翻訳中…';
      try {
        const response = await fetch(config.endpoint, {
          method: 'POST',
          credentials: 'same-origin',
          headers: {'X-Requested-With': 'XMLHttpRequest'},
          body: new URLSearchParams({_csrf: config.csrf, ajax: '1', article_text: text}),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || typeof data.translation !== 'string' || !data.translation.trim()) {
          throw new Error(data.error || (response.status === 403
            ? 'ページを再読み込みしてください。'
            : '翻訳に失敗しました。'));
        }
        translation.textContent = data.translation;
        show(true);
        status.textContent = '';
      } catch (error) {
        status.textContent = error.message || '翻訳に失敗しました。';
      } finally {
        button.disabled = false;
      }
    });
  }

  function scan(root, config) {
    if (root.matches?.(bodies) && !root.parentElement?.closest(bodies)) mount(root, config);
    root.querySelectorAll?.(bodies).forEach((body) => {
      if (!body.parentElement?.closest(bodies)) mount(body, config);
    });
  }

  function start() {
    if (started || !document.body) return;
    const config = settings();
    if (!config?.csrf || !config.endpoint) return;
    started = true;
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
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
