const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../xExtension-LibreTranslateJapanese/static/translate-ja.js'), 'utf8');

class Element {
  nodeType = 1;
  children = [];
  className = '';
  attributes = {};
  handler = {};
  text = '';
  append(...nodes) { nodes.forEach(node => { node.parentElement = this; this.children.push(node); }); }
  adjacent(node, offset) {
    node.parentElement = this.parentElement;
    const siblings = node.parentElement.children;
    siblings.splice(siblings.indexOf(this) + offset, 0, node);
  }
  before(node) { this.adjacent(node, 0); }
  after(node) { this.adjacent(node, 1); }
  set textContent(text) { this.text = text; this.children = []; }
  get textContent() { return this.text + this.children.map(n => n.textContent).join(''); }
  setAttribute(key, value) { this.attributes[key] = value; }
  addEventListener(type, fn) { this.handler[type] = fn; }
  async click() { if (!this.disabled) await this.handler.click({preventDefault() {}, stopPropagation() {}}); }
  matches(selectors) {
    return selectors.split(',').some(selector => {
      const parts = selector.trim().split(' ');
      const name = parts.pop().slice(1);
      return this.className.split(' ').includes(name) && (!parts.length || this.parentElement?.closest(parts[0]));
    });
  }
  closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector); }
  querySelectorAll(selector) {
    return this.children.flatMap(node => [...(node.matches(selector) ? [node] : []), ...node.querySelectorAll(selector)]);
  }
  query(selector) { return this.querySelectorAll(selector)[0]; }
}

function fixture() {
  const root = new Element();
  const addArticle = (text) => {
    const entry = new Element();
    entry.className = 'flux';
    const content = new Element();
    content.className = 'flux_content';
    const body = new Element();
    body.className = 'text';
    body.textContent = text;
    content.append(body);
    entry.append(content);
    root.append(entry);
    return entry;
  };
  const a = addArticle('Article A, not B.');
  const b = addArticle('Article B, not A.');
  let simulateMutation;
  const requests = [];
  const config = {extensions: {libretranslateJapanese: {endpoint: '?c=LibreTranslateJapanese&a=translate', csrf: 'fixture-token'}}};
  const sandbox = {
    document: {
      body: root, readyState: 'complete', addEventListener() {},
      getElementById(id) { return id === 'jsonVars' ? {textContent: JSON.stringify(config)} : root; },
      createElement() { return new Element(); },
      querySelectorAll: root.querySelectorAll.bind(root),
    },
    MutationObserver: class { constructor(fn) { simulateMutation = fn; } observe() {} },
    TextEncoder, URLSearchParams,
    fetch: async (url, options) => {
      requests.push({url, options});
      return requests.length === 2 ? {ok: false, status: 502, json: async () => ({error: '接続エラー'})}
        : {ok: true, json: async () => ({translation: '訳文 <img src="test">'})};
    },
  };
  vm.runInNewContext(source, sandbox);
  return {a, b, root, requests, addArticle, simulateMutation};
}

test('article-only AJAX, literal text, toggle without a second API call', async () => {
  const {a, b, requests} = fixture();
  const button = a.query('.ltja-button');
  assert.equal(requests.length, 0);
  await button.click();
  assert.equal(requests[0].url, '?c=LibreTranslateJapanese&a=translate');
  assert.equal(requests[0].options.body.get('article_text'), 'Article A, not B.');
  assert.equal(requests[0].options.body.get('_csrf'), 'fixture-token');
  assert.equal(requests[0].options.credentials, 'same-origin');
  assert.equal(a.query('.ltja-text').textContent, '訳文 <img src="test">');
  assert.equal(a.query('.ltja-result').hidden, false);
  assert.equal(b.query('.ltja-result').hidden, true);
  await button.click();
  assert.equal(a.query('.ltja-result').hidden, true);
  await button.click();
  assert.equal(a.query('.ltja-result').hidden, false);
  assert.equal(requests.length, 1);
});

test('error can be retried and dynamically inserted articles get one button', async () => {
  const {a, b, addArticle, simulateMutation} = fixture();
  await a.query('.ltja-button').click();
  const button = b.query('.ltja-button');
  await button.click();
  assert.equal(b.query('.ltja-status').textContent, '接続エラー');
  assert.equal(button.disabled, false);
  await button.click();
  assert.equal(b.query('.ltja-result').hidden, false);
  const next = addArticle('Next article.');
  simulateMutation([{addedNodes: [next, next.query('.text')]}]);
  assert.equal(next.querySelectorAll('.ltja-button').length, 1);
});
