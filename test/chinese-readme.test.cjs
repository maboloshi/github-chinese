const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'main.user.js'), 'utf8');
const context = vm.createContext({ URL, window: { location: new URL('https://github.com/owner/demo') } });
vm.runInContext(source.slice(source.indexOf('    function findChineseReadme('),
    source.indexOf('    let readmeView =')), context);

function find(links, files = [], ref = 'main') {
    const article = { querySelectorAll: () => links.map(href => ({ getAttribute: () => href })) };
    return context.findChineseReadme(article, 'owner/demo', ref,
        files.map(name => ({ name, contentType: 'file' })));
}

test('优先使用同仓库当前分支中的语言链接，允许子目录', () => {
    const target = '/Owner/Demo/blob/main/readme-translations/README.zh.md';
    assert.equal(find([target + '#intro'], ['README_CN.md']), target);
    assert.equal(find([], ['README.zh.md', 'README.zh-CN.md'], 'release/v1'),
        '/owner/demo/blob/release/v1/README.zh-CN.md');
});

test('不探测外站、其他仓库、其他分支或非简体 README', () => {
    assert.equal(find([
        'https://example.com/owner/demo/blob/main/README.zh.md',
        '/owner/other/blob/main/README.zh.md',
        '/owner/demo/blob/main2/README.zh.md',
        '/owner/demo/blob/main/README.zh-TW.md',
        '/owner/demo/blob/main/README.zh-Hant.md',
        '/owner/demo/blob/main/NOTREADME.zh.md',
        '/owner/demo/blob/main/%ff/README.zh.md',
    ], ['README.md', 'README.ja.md']), null);
});

test('默认自述已经是简体或繁体中文时保留原文', () => {
    for (const textContent of ['这是简体中文说明', '這是繁體中文說明', 'English README']) {
        const article = { cloneNode: () => ({ textContent, querySelectorAll: () => [] }) };
        assert.equal(context.isChineseReadme(article), !textContent.startsWith('English'));
    }
});
