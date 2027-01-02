// 交互浮层（导航抽屉、用户菜单、下拉菜单、悬浮提示）内的 characterData 原地更新：
// 即使当前页面未开启 characterDataPage，浮层内被 React 原地回写或切换的界面文案
// 仍应重新翻译，同时继续遵守 ignoreSelectors / ignoreMutationSelectors 忽略规则。
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'main.user.js'), 'utf8').replace(/\r\n/g, '\n');

function extractFunction(name) {
    const start = source.indexOf(`    function ${name}(`);
    assert.notEqual(start, -1, `${name} should exist`);
    const bodyStart = source.indexOf('{', start);
    let depth = 0;
    for (let index = bodyStart; index < source.length; index += 1) {
        if (source[index] === '{') depth += 1;
        if (source[index] === '}') depth -= 1;
        if (depth === 0) return source.slice(start, index + 1);
    }
    assert.fail(`could not extract ${name}`);
}

function createRunner(pageConfig) {
    const traversed = [];
    const context = vm.createContext({
        Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
        State: { pageConfig },
        CONFIG: { DEV: false },
        traverseNode: node => traversed.push(node),
        console: { log() {} },
    });
    vm.runInContext(
        [
            extractFunction('shouldIgnoreMutationNode'),
            extractFunction('shouldProcessCharacterData'),
            extractFunction('processMutations'),
            'globalThis.__process = processMutations;',
            'globalThis.__shouldProcess = shouldProcessCharacterData;',
        ].join('\n'),
        context,
    );
    return {
        traversed,
        process: mutations => context.__process(mutations),
        shouldProcess: node => context.__shouldProcess(node),
    };
}

function makeTextNode(matchedSelectors = []) {
    const matches = selector =>
        selector
            .split(',')
            .map(part => part.trim())
            .some(part => matchedSelectors.includes(part));
    const parentElement = {
        nodeType: 1,
        closest: selector => (matches(selector) ? parentElement : null),
    };
    return { nodeType: 3, parentElement };
}

test('非 characterDataPage 下，dialog / menu / tooltip 浮层内的文本变更会重新翻译，普通正文不触发', () => {
    const { traversed, process } = createRunner({
        characterData: false,
        ignoreMutationSelectors: '.notranslate, [contenteditable="true"]',
        ignoreSelectors: 'CODE, PRE, KBD, .comment-body',
    });

    const dialogText = makeTextNode(['[role="dialog"]']);
    const menuText = makeTextNode(['[role="menu"]']);
    const tooltipText = makeTextNode(['[role="tooltip"]']);
    const plainPageText = makeTextNode([]);

    process([
        { type: 'characterData', target: dialogText, addedNodes: [] },
        { type: 'characterData', target: menuText, addedNodes: [] },
        { type: 'characterData', target: tooltipText, addedNodes: [] },
        { type: 'characterData', target: plainPageText, addedNodes: [] },
    ]);

    assert.deepEqual(
        traversed,
        [dialogText, menuText, tooltipText],
        '只应额外处理交互浮层内的文本变更，不应波及普通页面正文',
    );
});

test('浮层内的忽略区域（代码、按键、正文、可编辑区、notranslate）不会被 characterData 放行', () => {
    const { traversed, process } = createRunner({
        characterData: false,
        ignoreMutationSelectors: '.notranslate, [contenteditable="true"], a[data-hovercard-type="user"]',
        ignoreSelectors: 'CODE, PRE, KBD, .comment-body',
    });

    const codeInDialog = makeTextNode(['[role="dialog"]', 'CODE']);
    const kbdInDialog = makeTextNode(['[role="dialog"]', 'KBD']);
    const commentInDialog = makeTextNode(['[role="dialog"]', '.comment-body']);
    const editableInDialog = makeTextNode(['[role="dialog"]', '[contenteditable="true"]']);
    const userInDialog = makeTextNode(['[role="dialog"]', 'a[data-hovercard-type="user"]']);
    const detachedText = { nodeType: 3, parentElement: null };

    process([
        { type: 'characterData', target: codeInDialog, addedNodes: [] },
        { type: 'characterData', target: kbdInDialog, addedNodes: [] },
        { type: 'characterData', target: commentInDialog, addedNodes: [] },
        { type: 'characterData', target: editableInDialog, addedNodes: [] },
        { type: 'characterData', target: userInDialog, addedNodes: [] },
        { type: 'characterData', target: detachedText, addedNodes: [] },
    ]);

    assert.deepEqual(traversed, [], '忽略区域与脱树节点必须被拦截');
});

test('页面本身开启 characterDataPage 时，保持原有全页文本变更处理行为', () => {
    const { traversed, process } = createRunner({
        characterData: true,
        ignoreMutationSelectors: '.notranslate',
        ignoreSelectors: 'CODE',
    });

    const pageText = makeTextNode([]);
    const skippedText = makeTextNode(['.notranslate']);

    process([
        { type: 'characterData', target: pageText, addedNodes: [] },
        { type: 'characterData', target: skippedText, addedNodes: [] },
    ]);

    assert.deepEqual(traversed, [pageText]);
});
