const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

for (const fileName of [
    'main.user.js',
    'main_zh-TW.user.js',
    'main(nju.edu).user.js',
    'main(greasyfork).user.js',
]) {
    test(`${fileName} restores CLI punctuation on token boundaries`, () => {
        const script = fs.readFileSync(path.join(__dirname, '..', fileName), 'utf8');
        const start = script.indexOf('    function applyCliPunctuation(source, text) {');
        assert.notEqual(start, -1, `${fileName} should define applyCliPunctuation`);

        let depth = 0;
        let end = -1;
        for (let index = script.indexOf('{', start); index < script.length; index++) {
            if (script[index] === '{') depth++;
            else if (script[index] === '}') {
                depth--;
                if (depth === 0) {
                    end = index + 1;
                    break;
                }
            }
        }
        assert.notEqual(end, -1, `${fileName} applyCliPunctuation should be balanced`);

        const context = vm.createContext({
            page: 'cli',
            State: { pageConfig: { currentPageType: 'cli' } },
        });
        vm.runInContext(`${script.slice(start, end)}\nthis.apply = applyCliPunctuation;`, context);

        for (const [source, translated, expected] of [
            // 句中逗号按词元边界回填，末尾不应出现重复标点
            ['Work with issues, pull requests, checks, releases and more.', '处理议题 拉取请求 检查 发行版等', '处理议题，拉取请求，检查，发行版等。'],
            ['Goodbye, context switching. Hello, terminal.', '再见 上下文切换 你好 终端', '再见，上下文切换。你好，终端。'],
            ['Call the GitHub API to script almost any action, and set a custom alias for any command.', '调用 GitHub API 将几乎任何操作脚本化 并为任意命令设置自定义别名', '调用 GitHub API 将几乎任何操作脚本化，并为任意命令设置自定义别名。'],
            ['GitHub CLI brings GitHub to your terminal. Free and open source.', 'GitHub CLI 将 GitHub 带到您的终端 免费且开源', 'GitHub CLI 将 GitHub 带到您的终端。免费且开源。'],
            // 箭头保留一个前置空格
            ['View all GitHub CLI commands →', '查看所有 GitHub CLI 命令', '查看所有 GitHub CLI 命令 →'],
            // 日期里的逗号不是分句标点
            ['September 5, 2026', '2026年9月5日', '2026年9月5日'],
            // 句首标点属于上一段文本，不前置到译文
            ['. Find workarounds and fixes for installation and update problems', '查找安装和更新问题的解决方法及修复方案', ' 查找安装和更新问题的解决方法及修复方案'],
            // 命令与 URL 保持原样
            ['winget install --id GitHub.cli', 'winget install --id GitHub.cli', 'winget install --id GitHub.cli'],
        ]) {
            assert.equal(context.apply(source, translated), expected, source);
        }
    });
}
