const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const { loadConfig } = require('./helpers/load-config.cjs');

// cli.github.com 首屏那块黑色终端是纯前端动画：脚本会逐字敲出命令、
// 回显 gh 的交互式提问（? Title / ? Release notes 等）。这些属于动态命令输出，
// 翻译会破坏命令语义，必须整块跳过。
for (const fileName of [
    'locals.js',
    'locals_zh-TW.js',
    'locals(greasyfork).js',
]) {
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

for (const [fileName, lang] of [
    ['locals.js', 'zh-CN'],
    ['locals_zh-TW.js', 'zh-TW'],
    ['locals(greasyfork).js', 'zh-CN'],
]) {
    test(`${fileName} translates the CLI command captions`, () => {
        const context = vm.createContext({});
        vm.runInContext(
            fs.readFileSync(path.join(__dirname, '..', fileName), 'utf8'),
            context,
            { filename: fileName },
        );
        const i18n = context.I18N[lang];
        const dict = { ...i18n.public.static, ...i18n.cli.static };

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
            const translated = dict[caption]
                ?? Object.entries(dict).find(([key]) => normalize(key) === normalize(caption))?.[1];
            assert.equal(typeof translated, 'string', `${fileName} 缺少说明文字译文：${caption}`);
            assert.match(translated, /[\u4e00-\u9fa5]/, `${caption} 的译文应为中文`);
        }
    });
}
