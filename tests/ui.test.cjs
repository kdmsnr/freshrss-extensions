const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../xExtension-LibreTranslate/static/translate.js'), 'utf8');

class Element {
  constructor(tag = 'div') { this.tag = tag; }
  nodeType = 1;
  childNodes = [];
  get children() { return this.childNodes.filter(node => node.nodeType === 1); }
  className = '';
  attributes = {};
  handler = {};
  append(...nodes) {
    for (let node of nodes) {
      if (typeof node === 'string') node = {nodeType: 3, textContent: node};
      node.parentElement = this;
      this.childNodes.push(node);
    }
  }
  replaceChildren(...nodes) { this.childNodes = []; this.append(...nodes); }
  after(node) {
    node.parentElement = this.parentElement;
    const siblings = node.parentElement.childNodes;
    siblings.splice(siblings.indexOf(this) + 1, 0, node);
  }
  set textContent(text) { this.replaceChildren(text); }
  get textContent() { return this.childNodes.map(n => n.textContent).join(''); }
  setAttribute(key, value) { this.attributes[key] = value; }
  addEventListener(type, fn) { this.handler[type] = fn; }
  async click() { if (!this.disabled) await this.handler.click({preventDefault() {}, stopPropagation() {}}); }
  matches(selectors) {
    return selectors.split(',').some(selector => {
      const parts = selector.trim().split(' ');
      const name = parts.pop();
      const matches = name.startsWith('.') ? this.className.split(' ').includes(name.slice(1)) : this.tag === name;
      return matches && (!parts.length || this.parentElement?.closest(parts[0]));
    });
  }
  closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector); }
  querySelectorAll(selector) {
    return this.children.flatMap(node => [...(node.matches(selector) ? [node] : []), ...node.querySelectorAll(selector)]);
  }
  query(selector) { return this.querySelectorAll(selector)[0]; }
  querySelector(selector) {
    if (!selector.startsWith(':scope > ')) return this.query(selector);
    for (const path of selector.split(', ')) {
      let nodes = [this];
      for (const part of path.split(' > ').slice(1)) {
        nodes = nodes.flatMap(node => node.children.filter(child => child.matches(part)));
      }
      if (nodes.length) return nodes[0];
    }
  }
}

function fixture(preferences = {}, translate) {
  const root = new Element();
  function el(tag, className, text = '') {
    const node = new Element(tag);
    node.className = className;
    if (text) node.append(text);
    return node;
  }
  const addArticle = (title, {withDate = true, reader = false} = {}) => {
    const entry = el('div', 'flux');
    const content = el('article', 'flux_content');
    const article = el('div', 'content');
    const header = el('header', '');
    const heading = el('h1', 'title');
    heading.append(el('a', 'go_website', title));
    const subtitle = el('div', 'subtitle');
    if (withDate) subtitle.append(el('span', 'date', '2026-11-29'));
    header.append(heading, subtitle);
    article.append(header, el('div', 'text', 'Article body.'));
    content.append(article);
    if (!reader) {
      const row = el('ul', 'flux_header');
      const item = el('li', 'item titleAuthorSummaryDate');
      const link = el('a', 'item-element title', title);
      link.append(' ', el('span', 'author', 'An Author'));
      item.append(link);
      if (withDate) item.append(el('span', 'date', '2026-11-29'));
      row.append(item);
      entry.append(row);
    }
    entry.append(content);
    root.append(entry);
    return entry;
  };
  const a = addArticle('First headline');
  const b = addArticle('Second headline', {reader: true});
  let simulateMutation;
  const requests = [];
  const config = {extensions: {libretranslate: {endpoint: '?c=LibreTranslate&a=translate', csrf: 'fixture-token', ...preferences}}};
  const sandbox = {
    document: {
      body: root, readyState: 'complete', addEventListener() {},
      getElementById(id) { return id === 'jsonVars' ? {textContent: JSON.stringify(config)} : root; },
      createElement(tag) { return new Element(tag); },
      querySelector: root.querySelector.bind(root),
      querySelectorAll: root.querySelectorAll.bind(root),
    },
    MutationObserver: class { constructor(fn) { simulateMutation = fn; } observe() {} },
    TextEncoder, URLSearchParams,
    fetch: async (url, options) => {
      requests.push({url, options});
      if (translate) return {ok: true, json: async () => translate(options.body)};
      return requests.length === 2 ? {ok: false, status: 502, json: async () => ({error: '接続エラー'})}
        : {ok: true, json: async () => ({translation: '訳文 <img src="test">'})};
    },
  };
  vm.runInNewContext(source, sandbox);
  return {a, b, root, requests, addArticle, simulateMutation};
}

test('collapsed row translates only its title and preserves the original links, author and body', async () => {
  const {a, b, requests} = fixture();
  const row = a.query('.flux_header');
  const link = row.query('.title');
  const heading = a.query('.go_website');
  const author = link.query('.author');
  const button = row.query('.ltja-button');
  assert.equal(button.parentElement, row.query('.date'));
  assert.equal(requests.length, 0);
  await button.click();
  assert.equal(requests[0].url, '?c=LibreTranslate&a=translate');
  assert.deepEqual(Object.fromEntries(requests[0].options.body), {
    _csrf: 'fixture-token', ajax: '1', article_title: 'First headline',
  });
  assert.equal(requests[0].options.credentials, 'same-origin');
  assert.equal(link.query('.ltja-title').textContent, '訳文 <img src="test">');
  assert.equal(heading.textContent, link.query('.ltja-title').textContent);
  assert.equal(link.query('.author'), author);
  assert.equal(a.query('.text').textContent, 'Article body.');
  assert.equal(b.query('.title').textContent, 'Second headline');
  await button.click();
  assert.equal(link.textContent, 'First headline An Author');
  assert.equal(heading.textContent, 'First headline');
  assert.equal(row.query('.title'), link);
  await button.click();
  assert.equal(requests.length, 1);
  assert.equal(button.textContent, '原題に戻す');
});

test('reading view uses its header date and retries after an error', async () => {
  const {a, b, requests} = fixture();
  await a.query('.ltja-button').click();
  const button = b.query('.ltja-button');
  assert.equal(button.parentElement, b.query('.date'));
  await button.click();
  assert.equal(b.query('.ltja-status').textContent, '接続エラー');
  assert.equal(b.query('.title').textContent, 'Second headline');
  assert.equal(button.disabled, false);
  await button.click();
  assert.equal(requests[2].options.body.get('article_title'), 'Second headline');
  assert.equal(b.query('.ltja-title').lang, 'ja');
});

test('dynamically added rows without dates get one button and need no body text', async () => {
  const {addArticle, simulateMutation, requests} = fixture();
  const entry = addArticle('Title only', {withDate: false});
  entry.query('.text').textContent = '';
  simulateMutation([{addedNodes: [entry, entry.query('.flux_header')]}]);
  const row = entry.query('.flux_header');
  assert.equal(entry.querySelectorAll('.ltja-button').length, 1);
  await row.query('.ltja-button').click();
  assert.equal(requests[0].options.body.get('article_title'), 'Title only');
});

test('a blank title never falls back to the author or body', () => {
  const {addArticle, simulateMutation} = fixture();
  const entry = addArticle(' ');
  simulateMutation([{addedNodes: [entry]}]);
  assert.equal(entry.query('.ltja-button'), undefined);
});

test('body-only sends the body, applies the target language, and restores the original body', async () => {
  const {a, requests} = fixture({part: 'body', target: 'fr'}, () => ({translation: 'Texte traduit'}));
  const original = a.query('.text');
  const button = a.query('.ltja-button');
  await button.click();
  assert.equal(requests[0].options.body.get('article_text'), 'Article body.');
  assert.equal(requests[0].options.body.has('article_title'), false);
  assert.equal(a.query('.go_website').textContent, 'First headline');
  assert.equal(original.hidden, true);
  const translated = a.query('.ltja-body');
  assert.equal(translated.textContent, 'Texte traduit');
  assert.equal(translated.lang, 'fr');
  await button.click();
  assert.equal(original.hidden, false);
  assert.equal(translated.hidden, true);
  await button.click();
  assert.equal(requests.length, 1);
});

test('both parts switch together after a complete response, including after retry', async () => {
  let results = ['incomplete'];
  const {b, requests} = fixture({part: 'both', target: 'de'}, () => ({translations: results}));
  const button = b.query('.ltja-button');
  await button.click();
  assert.equal(b.query('.ltja-title'), undefined);
  assert.equal(b.query('.ltja-body'), undefined);
  results = ['Überschrift', 'Text'];
  await button.click();
  assert.deepEqual(Object.fromEntries(requests[1].options.body), {
    _csrf: 'fixture-token', ajax: '1', article_title: 'Second headline', article_text: 'Article body.',
  });
  assert.equal(b.query('.ltja-title').lang, 'de');
  assert.equal(b.query('.ltja-title').textContent, 'Überschrift');
  assert.equal(b.query('.ltja-body').textContent, 'Text');
  await button.click();
  assert.equal(b.query('.go_website').textContent, 'Second headline');
  assert.equal(b.query('.text').hidden, false);
});
