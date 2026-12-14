const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const runtimeScripts = [
    'main.user.js',
    'main(nju.edu).user.js',
    'main_zh-TW.user.js',
    'main(greasyfork).user.js',
];

function extractFunction(source, name) {
    const start = source.indexOf(`    function ${name}(`);
    assert.notEqual(start, -1, `${name} should exist in the userscript`);

    const bodyStart = source.indexOf('{', start);
    let depth = 0;

    for (let index = bodyStart; index < source.length; index += 1) {
        if (source[index] === '{') depth += 1;
        if (source[index] === '}') depth -= 1;
        if (depth === 0) return source.slice(start, index + 1);
    }

    assert.fail(`could not extract ${name} from the userscript`);
}

function loadTimeTranslator(source) {
    const body = ['transTimeElement', 'transTimeText']
        .map(name => extractFunction(source, name))
        .join('\n\n');

    return vm.runInNewContext(`(function () {\n${body}\nreturn transTimeElement;\n})()`);
}

function translateTime(fileName, text) {
    const filePath = path.join(__dirname, '..', fileName);
    const source = fs.readFileSync(filePath, 'utf8');
    const translate = loadTimeTranslator(source);
    const element = { textContent: text };

    translate(element);

    return element.textContent;
}

for (const fileName of runtimeScripts) {
    test(`${fileName} removes the leftover on from translated timestamps`, () => {
        assert.equal(translateTime(fileName, '打开于 on 7月15日'), '打开于 7月15日');
    });

    test(`${fileName} reorders English month-first dates into Chinese order`, () => {
        assert.equal(translateTime(fileName, 'on Jan 5, 2026'), '2026年1月5日');
        assert.equal(translateTime(fileName, 'Sep 5, 2026'), '2026年9月5日');
    });

    test(`${fileName} reorders English day-first dates into Chinese order`, () => {
        assert.equal(translateTime(fileName, '5 Jan 2026'), '2026年1月5日');
        assert.equal(translateTime(fileName, 'on 15 September 2026'), '2026年9月15日');
    });

    test(`${fileName} translates English relative timestamps`, () => {
        // 繁體版沿用繁體用字
        const traditional = fileName === 'main_zh-TW.user.js';

        assert.equal(translateTime(fileName, '2 days ago'), '2天前');
        assert.equal(translateTime(fileName, '3 hours ago'), traditional ? '3小時前' : '3小时前');
        assert.equal(translateTime(fileName, '1 month ago'), traditional ? '1個月前' : '1个月前');
    });

    test(`${fileName} keeps non-date text untouched`, () => {
        for (const text of ['v2.1.0', 'Octocat', 'abc123', '3m ago', 'Jan 2026', '2026-01-05']) {
            assert.equal(translateTime(fileName, text), text);
        }
    });
}
