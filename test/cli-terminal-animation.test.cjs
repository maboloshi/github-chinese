const assert = require('node:assert/strict');
const test = require('node:test');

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
