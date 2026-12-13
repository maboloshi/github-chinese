const assert = require('node:assert/strict');
const test = require('node:test');

const { loadApplyPunctuation } = require('./helpers/cli.cjs');

for (const fileName of [
    'main.user.js',
    'main_zh-TW.user.js',
    'main(nju.edu).user.js',
    'main(greasyfork).user.js',
]) {
    test(`${fileName} 不把括号内的标点当作句读回填`, () => {
        const apply = loadApplyPunctuation(fileName);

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
        for (const [source, translated, expected] of [
            [
                'Work with issues, pull requests, checks, releases and more.',
                '处理议题 拉取请求 检查 发行版等',
                '处理议题、拉取请求、检查、发行版等。',
            ],
            [
                'Goodbye, context switching. Hello, terminal.',
                '再见 上下文切换 你好 终端',
                '再见，上下文切换。你好，终端。',
            ],
            // 日期里的逗号不是分句标点
            [
                'September 5, 2026',
                '2026年9月5日',
                '2026年9月5日',
            ],
        ]) {
            assert.equal(loadApplyPunctuation(fileName)(source, translated), expected);
        }
    });
}
