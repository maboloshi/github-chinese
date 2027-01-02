'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const MAIN_PATH = path.join(__dirname, '..', 'main.user.js');
const MAIN_SCRIPT = fs.readFileSync(MAIN_PATH, 'utf8');
const Node = { ELEMENT_NODE: 1, TEXT_NODE: 3 };
const NodeFilter = { SHOW_ELEMENT: 1, SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 };

function matches(el, list) {
    if (!list || el.nodeType !== 1) return false;
    return list.split(',').some(raw => {
        let s = raw.trim();
        const attr = s.match(/\[([^\]=]+)="([^"]*)"\]/);
        if (attr) { if (el.attrs[attr[1]] !== attr[2]) return false; s = s.replace(attr[0], ''); }
        const classes = [...s.matchAll(/\.([\w-]+)/g)].map(m => m[1]);
        const cls = new Set((el.className || '').split(/\s+/).filter(Boolean));
        if (classes.some(c => !cls.has(c))) return false;
        const tag = s.replace(/\.[\w-]+/g, '').trim();
        return (!tag || el.tagName === tag.toUpperCase()) && Boolean(tag || classes.length || attr);
    });
}

function el(tagName, props = {}) {
    const node = {
        nodeType: 1, tagName: tagName.toUpperCase(), className: '', type: '',
        placeholder: '', ariaLabel: '', value: '', dataset: {}, attrs: {},
        parentNode: null, parentElement: null, childNodes: [],
        ...props,
        get firstChild() { return this.childNodes[0] || null; },
        classList: { contains: name => (node.className || '').split(/\s+/).includes(name) },
        appendChild(child) { child.parentNode = child.parentElement = node; node.childNodes.push(child); return child; },
        matches: list => matches(node, list),
        closest(list) { for (let cur = node; cur; cur = cur.parentElement) if (cur.matches(list)) return cur; return null; },
        querySelector: () => null, querySelectorAll: () => [],
    };
    return node;
}

const txt = data => ({
    nodeType: 3, data, parentNode: null, parentElement: null, childNodes: [], firstChild: null,
    get length() { return this.data.length; },
});

// Strict DOM TreeWalker: starts at root, nextNode() visits only descendants,
// never invokes filter on root and never returns root.
function createTreeWalker(root, whatToShow, filter) {
    const accept = typeof filter === 'function' ? filter : (n => filter?.acceptNode(n) ?? 1);
    const check = n => (whatToShow & (n.nodeType === 1 ? 1 : (n.nodeType === 3 ? 4 : 0))) ? accept(n) : 3;
    const nextSib = n => { const s = n.parentNode?.childNodes || []; return s[s.indexOf(n) + 1] || null; };
    const walker = {
        root, whatToShow, currentNode: root,
        nextNode() {
            let node = walker.currentNode, res = 1;
            while (true) {
                while (res !== 2 && node.firstChild) {
                    res = check((node = node.firstChild));
                    if (res === 1) return (walker.currentNode = node);
                }
                let sib = null;
                for (let cur = node; cur && cur !== root; cur = cur.parentNode) if ((sib = nextSib(cur))) break;
                if (!sib) return null;
                res = check((node = sib));
                if (res === 1) return (walker.currentNode = node);
            }
        },
    };
    return walker;
}

function createRuntime() {
    const documentElement = el('HTML'), head = documentElement.appendChild(el('HEAD')), body = documentElement.appendChild(el('BODY'));
    head.querySelector = sel => sel.includes('octolytics-dimension-repository_nwo') ? { content: 'acme/project' }
        : (sel.includes('analytics-location') ? { content: '/<user-name>/<repo-name>' } : null);
    let bodyObserverCallback = null;
    const errors = [];
    class MockMutationObserver {
        constructor(cb) { this.cb = cb; }
        observe(target) { if (target === body) bodyObserverCallback = this.cb; }
        disconnect() {} takeRecords() { return []; }
    }
    const I18N = {
        conf: { rePagePath: /^\/$/, rePagePathRepo: /^\/[^/]+\/[^/]+\/(issues)/, rePagePathOrg: /^\/orgs/, characterDataPage: ['repository'], ignoreMutationSelectorPage: { '*': ['[contenteditable="true"]'] }, ignoreSelectorPage: { '*': ['CODE', '.comment-body'] } },
        'zh-CN': { public: { static: { Search: '搜索', Issues: '议题' }, regexp: [], selector: [] }, repository: { static: {}, regexp: [], selector: [], title: { static: {}, regexp: [] } } },
    };
    const context = vm.createContext({
        window: { location: { href: 'https://github.com/acme/project', hostname: 'github.com', pathname: '/acme/project', search: '' }, addEventListener() {} },
        document: { readyState: 'complete', title: 'acme/project', documentElement, head, body, createTreeWalker, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
        Node, NodeFilter, MutationObserver: MockMutationObserver, URLSearchParams, I18N,
        performance: { now: () => 0 }, setTimeout, clearTimeout,
        console: { log() {}, warn() {}, error: (...args) => errors.push(args) },
        GM_getValue: (_k, v) => v, GM_setValue() {}, GM_addStyle() {},
        GM_registerMenuCommand: () => 1, GM_unregisterMenuCommand() {}, GM_notification() {}, GM_xmlhttpRequest() {},
        alert: msg => { throw new Error(`Unexpected alert: ${msg}`); },
    });
    vm.runInContext(MAIN_SCRIPT, context, { filename: MAIN_PATH });
    assert.equal(typeof bodyObserverCallback, 'function');
    assert.deepEqual(errors, []);
    return { body, processMutations: ms => { bodyObserverCallback(ms); assert.deepEqual(errors, []); } };
}

test('Case A: attribute mutation on root <input> translates placeholder', () => {
    const rt = createRuntime();
    const input = rt.body.appendChild(el('INPUT', { type: 'text', placeholder: 'Search' }));
    rt.processMutations([{ type: 'attributes', target: input, addedNodes: [] }]);
    assert.equal(input.placeholder, '搜索');
});

test('Case B: inserting ignored root <code> element skips translating descendants', () => {
    const rt = createRuntime();
    const container = rt.body.appendChild(el('DIV'));
    const code = container.appendChild(el('CODE'));
    const text = code.appendChild(el('SPAN')).appendChild(txt('Issues'));
    rt.processMutations([{ type: 'childList', target: container, addedNodes: [code] }]);
    assert.equal(text.data, 'Issues');
});

test('Case C: characterData mutation on text node inside ignored <code> skips translation', () => {
    const rt = createRuntime();
    const text = rt.body.appendChild(el('CODE')).appendChild(txt('Issues'));
    rt.processMutations([{ type: 'characterData', target: text, addedNodes: [] }]);
    assert.equal(text.data, 'Issues');
});

test('Case D: element root inside ignored ancestor skips translation', () => {
    const rt = createRuntime();
    const code = rt.body.appendChild(el('CODE'));
    const span = code.appendChild(el('SPAN'));
    const text = span.appendChild(txt('Issues'));
    rt.processMutations([{ type: 'childList', target: code, addedNodes: [span] }]);
    assert.equal(text.data, 'Issues');
});

test('Case E: element root inside breadcrumb identifier link skips translation', () => {
    const rt = createRuntime();
    const nav = rt.body.appendChild(el('NAV', { attrs: { 'data-component': 'Breadcrumbs' } }));
    const link = nav.appendChild(el('A', { pathname: '/acme/project' }));
    const span = link.appendChild(el('SPAN'));
    const text = span.appendChild(txt('Issues'));
    rt.processMutations([{ type: 'childList', target: link, addedNodes: [span] }]);
    assert.equal(text.data, 'Issues');
});
