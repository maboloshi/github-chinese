const assert = require('node:assert/strict');
const test = require('node:test');

const { loadI18N } = require('./helpers/load-config.cjs');
const { loadFunction } = require('./helpers/user-script.cjs');

const SELECTOR = 'a.announcement-banner[aria-label]';

// 主脚本：页面配置带 ariaLabelSelectors，元素判断同时保留原有 tooltipped 行为
for (const [fileName, lang, localeFile] of [
    ['main.user.js', 'zh-CN', 'locals.js'],
    ['main_zh-TW.user.js', 'zh-TW', 'locals_zh-TW.js'],
    ['main(nju.edu).user.js', 'zh-CN', 'locals.js'],
]) {
    const i18n = loadI18N(localeFile);

    test(`${fileName} 把横幅规则挂在 CLI 页面类型下`, () => {
        // 横幅位于 cli.github.com 首页；该站点解析为 pageType=cli，不是 github.com 的 homepage
        const buildPageConfig = loadFunction(fileName, '    function buildPageConfig(pageType) {', {
            I18N: i18n,
            CONFIG: { LANG: lang },
            window: { location: { pathname: '/' } },
            getRequiredLiteral: () => null,
        });

        assert.deepEqual([...buildPageConfig('cli').ariaLabelSelectors], [SELECTOR]);
        assert.deepEqual([...buildPageConfig('homepage').ariaLabelSelectors], []);
    });

    test(`${fileName} 只翻译 tooltipped 或配置选择器命中的 aria-label`, () => {
        const shouldTranslateAriaLabel = loadFunction(fileName, '    function shouldTranslateAriaLabel(node) {', {
            State: { pageConfig: { ariaLabelSelectors: [SELECTOR] } },
        });

        assert.equal(
            shouldTranslateAriaLabel({ className: 'announcement-banner', matches: selector => selector === SELECTOR }),
            true,
            '命中页面配置的选择器时应翻译',
        );
        assert.equal(shouldTranslateAriaLabel({ className: 'tooltipped', matches: () => false }), true, 'tooltipped 行为应保留');
        assert.equal(shouldTranslateAriaLabel({ className: 'other', matches: () => false }), false, '未命中的元素不应翻译');
    });

    test(`${fileName} 对命中配置的横幅翻译 ariaLabel`, () => {
        const calls = [];
        const handleElementNode = loadFunction(fileName, '    function handleElementNode(node) {', {
            State: { pageConfig: { ariaLabelSelectors: [SELECTOR] } },
            shouldTranslateAriaLabel: node => node.matches(SELECTOR),
            transElementAttrs: (target, attr) => calls.push([target, attr]),
            transTimeElement: () => {},
        });
        const banner = {
            tagName: 'A',
            className: 'announcement-banner',
            dataset: {},
            matches: selector => selector === SELECTOR,
        };

        handleElementNode(banner);

        assert.ok(calls.some(([target, attr]) => target === banner && attr === 'ariaLabel'), '应写入 ariaLabel');
    });
}

// greasyfork 变体没有 pageConfig，按全局 page 与词库配置判断
test('main(greasyfork).user.js 只翻译 tooltipped 或配置选择器命中的 aria-label', () => {
    const i18n = loadI18N('locals(greasyfork).js');
    const helperFor = page => loadFunction(
        'main(greasyfork).user.js',
        '    function shouldTranslateAriaLabel(node) {',
        { I18N: i18n, page },
    );

    const cli = helperFor('cli');
    const homepage = helperFor('homepage');
    const banner = { className: 'announcement-banner', matches: selector => selector === SELECTOR };

    assert.equal(cli(banner), true, 'CLI 页面应命中横幅选择器');
    assert.equal(homepage(banner), false, '非 CLI 页面不应受该选择器影响');
    assert.equal(cli({ className: 'tooltipped', matches: () => false }), true, 'tooltipped 行为应保留');
    assert.equal(cli({ className: 'other', matches: () => false }), false, '未命中的元素不应翻译');
});
