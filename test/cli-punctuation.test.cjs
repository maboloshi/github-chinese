const assert = require('node:assert/strict');
const test = require('node:test');

const { loadApplyPunctuation } = require('./helpers/cli.cjs');

for (const fileName of [
    'main.user.js',
    'main_zh-TW.user.js',
    'main(nju.edu).user.js',
    'main(greasyfork).user.js',
]) {
    test(`${fileName} restores CLI punctuation on token boundaries`, () => {
        const apply = loadApplyPunctuation(fileName);

        for (const [source, translated, expected] of [
            // 并列项之间用顿号，句末仍是句号
            ['Work with issues, pull requests, checks, releases and more.', '处理议题 拉取请求 检查 发行版等', '处理议题、拉取请求、检查、发行版等。'],
            ['Create issues, pull requests and more.', '新建议题 拉取请求等', '新建议题、拉取请求等。'],
            // "A, B and C" 是清单；", and <分句>" 是连接分句，两者不能混用
            ['See the status of open issues and pull requests, and see what’s waiting for review.', '查看未关闭议题和拉取请求的状态 并了解有哪些等待审查', '查看未关闭议题和拉取请求的状态，并了解有哪些等待审查。'],
            // 呼语后的逗号不是并列项
            ['Goodbye, context switching. Hello, terminal.', '再见 上下文切换 你好 终端', '再见，上下文切换。你好，终端。'],
            ['Call the GitHub API to script almost any action, and set a custom alias for any command.', '调用 GitHub API 将几乎任何操作脚本化 并为任意命令设置自定义别名', '调用 GitHub API 将几乎任何操作脚本化，并为任意命令设置自定义别名。'],
            ['GitHub CLI brings GitHub to your terminal. Free and open source.', 'GitHub CLI 将 GitHub 带到您的终端 免费且开源', 'GitHub CLI 将 GitHub 带到您的终端。免费且开源。'],
            // 箭头保留一个前置空格
            ['View all GitHub CLI commands →', '查看所有 GitHub CLI 命令', '查看所有 GitHub CLI 命令 →'],
            // 日期里的逗号不是分句标点
            ['September 5, 2026', '2026年9月5日', '2026年9月5日'],
            // 句首标点属于上一段文本，不前置到译文
            ['. Find workarounds and fixes for installation and update problems', '查找安装和更新问题的解决方法及修复方案', ' 查找安装和更新问题的解决方法及修复方案'],
            // 译文已自带同一标点时不再重复回填
            ['Are you looking for a terminal agent? Check out GitHub Copilot CLI', '正在尋找終端機 AI 代理？查看 GitHub Copilot CLI', '正在尋找終端機 AI 代理？查看 GitHub Copilot CLI'],
            ['A. B. C.', '甲。乙。丙', '甲。乙。丙'],
            // 命令与 URL 保持原样
            ['winget install --id GitHub.cli', 'winget install --id GitHub.cli', 'winget install --id GitHub.cli'],
        ]) {
            assert.equal(apply(source, translated), expected, source);
        }
    });
}
