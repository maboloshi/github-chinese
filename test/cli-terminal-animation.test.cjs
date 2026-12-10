const assert = require('node:assert/strict');
const test = require('node:test');

const { loadConfig, loadI18N } = require('./helpers/load-config.cjs');

// 三个词库都需要覆盖相同的 CLI 页面行为，语言用于取对应词典。
const localeFiles = [
    ['locals.js', 'zh-CN'],
    ['locals_zh-TW.js', 'zh-TW'],
    ['locals(greasyfork).js', 'zh-CN'],
];

// cli.github.com 首屏那块黑色终端是纯前端动画：脚本会逐字敲出命令、
// 回显 gh 的交互式提问（? Title / ? Release notes 等）。这些属于动态命令输出，
// 翻译会破坏命令语义，必须整块跳过。
for (const [fileName] of localeFiles) {
    test(`${fileName} keeps the CLI terminal animation out of translation`, () => {
        const config = loadConfig(fileName);

        assert.ok(
            config.ignoreSelectorPage.cli?.includes('.cli-window'),
            '首次遍历必须跳过终端动画容器',
        );
        assert.ok(
            config.ignoreMutationSelectorPage.cli?.includes('.cli-window'),
            'MutationObserver 必须忽略终端动画容器的动态更新',
        );
    });
}

test('CLI 忽略规则按页面类型注入，不影响其他页面', () => {
    const config = loadConfig('locals.js');

    assert.equal(config.ignoreSelectorPage.cli.length, 1);
    assert.equal(config.ignoreMutationSelectorPage.cli.length, 1);
    // 其他页面不应被带上这条规则
    assert.equal(config.ignoreSelectorPage.repository?.includes('.cli-window'), false);
    assert.equal(config.ignoreMutationSelectorPage.repository?.includes('.cli-window'), false);
});

const normalize = text => text.replace(/[.!?,:;→]/g, '').replace(/\s+/g, ' ').trim();

/**
 * 断言词库为某条原文提供了中文译文。
 * 先精确匹配，再按忽略标点与空白的方式回退匹配。
 *
 * @param {object} dict 合并后的词库
 * @param {string} source 页面上的原文
 * @param {string} missingMessage 缺少译文时的失败说明（不含原文本身）
 */
function assertChineseTranslation(dict, source, missingMessage) {
    const translated = dict[source]
        ?? Object.entries(dict).find(([key]) => normalize(key) === normalize(source))?.[1];
    assert.equal(typeof translated, 'string', `${missingMessage}：${source}`);
    assert.match(translated, /[\u4e00-\u9fa5]/, `${source} 的译文应为中文`);
}

for (const [fileName, lang] of localeFiles) {
    const i18n = loadI18N(fileName)[lang];
    const dict = { ...i18n.public.static, ...i18n.cli.static };

    test(`${fileName} translates the CLI command captions`, () => {
        // 命令动画（$ gh xxx）与输出动画之间的 p.command 说明文字属于自然语言，必须翻译；
        // 终端容器内的动态输出则必须跳过，两者是不同区域。
        // 页面上的句子以英文句点结尾，这里统一补一次，避免每行重复书写句点。
        for (const caption of [
            'Run GitHub Copilot CLI',
            "View and filter a repository's open issues",
            'Check on the status of your pull requests',
            'Check out pull requests locally',
            'Create a new pull request',
            "View your pull requests' checks",
            'Create a new release',
            'View repository READMEs',
            'Create a shortcut for a gh command',
        ].map(sentence => `${sentence}.`)) {
            assertChineseTranslation(dict, caption, `${fileName} 缺少说明文字译文`);
        }
    });

    test(`${fileName} translates the footer social titles`, () => {
        // 页脚社交媒体图标链接没有可见文本，标题挂在 title 属性上，
        // 由 handleElementNode 的 A 标签分支经 transElementAttr 翻译。
        for (const title of [
            'GitHub on Twitter',
            'GitHub on Facebook',
            'GitHub on YouTube',
            'GitHub on Linkedin',
            "GitHub's organization",
        ]) {
            assertChineseTranslation(dict, title, `${fileName} 缺少社交媒体标题译文`);
        }
    });
}
