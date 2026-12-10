const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

/**
 * 从脚本中截取 applyCliPunctuation 并在隔离上下文中取出。
 *
 * @param {string} fileName 仓库根目录下的脚本文件名
 */
function loadApplyCliPunctuation(fileName) {
    const source = fs.readFileSync(path.join(__dirname, '..', fileName), 'utf8');
    const start = source.indexOf('    function applyCliPunctuation(source, text) {');
    assert.notEqual(start, -1, `${fileName} 应定义 applyCliPunctuation`);

    let depth = 0;
    let end = -1;
    for (let index = source.indexOf('{', start); index < source.length; index++) {
        if (source[index] === '{') depth++;
        else if (source[index] === '}') {
            depth--;
            if (depth === 0) {
                end = index + 1;
                break;
            }
        }
    }
    assert.notEqual(end, -1, `${fileName} applyCliPunctuation 花括号应闭合`);

    const context = vm.createContext({
        page: 'cli',
        State: { pageConfig: { currentPageType: 'cli' } },
    });
    vm.runInContext(`${source.slice(start, end)}\nthis.apply = applyCliPunctuation;`, context);
    return context.apply;
}

for (const fileName of [
    'main.user.js',
    'main_zh-TW.user.js',
    'main(nju.edu).user.js',
    'main(greasyfork).user.js',
]) {
    test(`${fileName} 不把括号内的标点当作句读回填`, () => {
        const apply = loadApplyCliPunctuation(fileName);

        // 括号内的逗号属于并列项，译文自行使用顿号，不应再追加全角逗号
        assert.equal(
            apply('Linux — apt (Debian, Ubuntu)', 'Linux——apt（Debian、Ubuntu）'),
            'Linux——apt（Debian、Ubuntu）',
        );
        assert.equal(
            apply('Linux — zypper (openSUSE, SUSE)', 'Linux——zypper（openSUSE、SUSE）'),
            'Linux——zypper（openSUSE、SUSE）',
        );
        // 全角括号同样适用
        assert.equal(
            apply('Run gh (alpha, beta).', '运行 gh（alpha、beta）'),
            '运行 gh（alpha、beta）。',
        );
    });

    test(`${fileName} 仍回填括号外的句读标点`, () => {
        const apply = loadApplyCliPunctuation(fileName);

        assert.equal(
            apply('Work with issues, pull requests, checks, releases and more.', '处理议题 拉取请求 检查 发行版等'),
            '处理议题，拉取请求，检查，发行版等。',
        );
        assert.equal(
            apply('Goodbye, context switching. Hello, terminal.', '再见 上下文切换 你好 终端'),
            '再见，上下文切换。你好，终端。',
        );
        // 日期里的逗号不是分句标点
        assert.equal(apply('September 5, 2026', '2026年9月5日'), '2026年9月5日');
    });
}
