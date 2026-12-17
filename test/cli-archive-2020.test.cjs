const assert = require('node:assert/strict');
const test = require('node:test');

const { CLI_VARIANTS, testCliArchiveTranslations } = require('./helpers/cli-archive.cjs');
const { loadCliNormalizer } = require('./helpers/cli.cjs');
const { loadI18N } = require('./helpers/load-config.cjs');

testCliArchiveTranslations({
    title: '覆盖 2020 年 CLI Beta 存档页的文案',
    missingMessage: '缺少存档页译文',
    // 2020-02-12 的 GitHub CLI Beta 存档页文案。该页与现版 cli.github.com 的
    // 结构、用词都不同，单列成表便于核对存档页的覆盖情况。
    sources: [
        'Beta',
        'Run',
        'Download for Mac',
        'Download for Linux',
        'Other',
        'Check out our docs for more info and view all GitHub CLI commands.',
        'Read the manual',
        'View and filter a repository’s open issues.',
        'Create a pull request.',
        'Easy creation',
        'Create pull requests and issues without leaving the command line.',
        'Quick status checks',
        'See the status of open issues and pull requests, and see what’s waiting for review.',
        'Seamless navigation',
        'Filter issues and pull requests, and open them in your browser.',
        'GitHub CLI is ready for your terminal. It’s free and open source—getting better with every fork.',
        'Contribute and learn more',
        'Help us make GitHub CLI fit the way you work by sharing feedback. And find more information about how to use it in our manual and release notes.',
        'Share your feedback in our repository',
        'Check out the release notes',
        'Professional Services',
        'Learning Lab',
    ],
});

for (const [, , scriptFileName] of CLI_VARIANTS) {
    const normalize = loadCliNormalizer(scriptFileName);

    test(`${scriptFileName} 的 CLI 查找忽略弯引号差异`, () => {
        // 存档页用的是排版用的弯引号，词库沿用直引号；两者应视为同一字符
        for (const [curly, straight] of [
            ['View and filter a repository’s open issues', "View and filter a repository's open issues"],
            ['“quoted”', '"quoted"'],
        ]) {
            assert.equal(normalize(curly), normalize(straight), `${curly} 应与直引号写法归一化一致`);
        }
    });
}

test('CLI 存档页标题已翻译', () => {
    // greasyfork 变体的词库没有 cli.title 段，transTitle 读的是顶层 title 词库
    for (const [fileName, lang, titlePath, expected] of [
        ['locals.js', 'zh-CN', ['cli', 'title', 'static'], 'GitHub CLI Beta | 将 GitHub 带到命令行'],
        ['locals_zh-TW.js', 'zh-TW', ['cli', 'title', 'static'], 'GitHub CLI Beta | 將 GitHub 帶到命令列'],
        ['locals(greasyfork).js', 'zh-CN', ['title', 'static'], 'GitHub CLI Beta | 将 GitHub 带到命令行'],
    ]) {
        assert.equal((titlePath.reduce((node, key) => node[key], loadI18N(fileName)[lang]))['GitHub CLI Beta | Take GitHub to the command line'], expected, fileName);
    }
});
