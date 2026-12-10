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

// 静态词典查找：先精确匹配，未命中再按忽略标点与空白的方式回退匹配
function lookupStatic(dict, source) {
    return dict[source]
        ?? Object.entries(dict).find(([key]) => normalize(key) === normalize(source))?.[1];
}

/**
 * 断言词库为某条原文提供了本地化译文（只要求是中文，不比对具体措辞）。
 *
 * @param {object} dict 合并后的词库
 * @param {string} source 页面上的原文
 * @param {string} missingMessage 缺少译文时的失败说明（不含原文本身）
 */
function assertChineseTranslation(dict, source, missingMessage) {
    const translated = lookupStatic(dict, source);
    assert.equal(typeof translated, 'string', `${missingMessage}：${source}`);
    assert.notEqual(translated, source, `${source} 的译文不应与原文相同`);
    assert.match(translated, /[\u4e00-\u9fa5]/, `${source} 的译文应为中文`);
}

/**
 * 复现 fetchTransResult 的查找顺序：静态词典优先，未命中再按正则规则替换。
 *
 * @param {object} dict 合并后的静态词库
 * @param {Array<[RegExp, string|Function]>} regexpRules 页面正则规则（页面前、公共后）
 * @param {string} source 页面上的原文
 * @returns {string|undefined} 译文，未命中时为 undefined
 */
function translate(dict, regexpRules, source) {
    const staticHit = lookupStatic(dict, source);
    if (typeof staticHit === 'string') return staticHit;

    for (const [pattern, replacement] of regexpRules) {
        const result = source.replace(pattern, replacement);
        if (result !== source) return result;
    }

    return undefined;
}

// 逐条比对「原文 → 期望译文」表，resolve 按运行时顺序（静态 → 正则）取译文
function assertTranslationTable(resolve, expected, message) {
    for (const [source, translation] of Object.entries(expected)) {
        assert.equal(resolve(source), translation, `${message}：${source}`);
    }
}

for (const [fileName, lang] of localeFiles) {
    const i18n = loadI18N(fileName)[lang];
    const dict = { ...i18n.public.static, ...i18n.cli.static };
    const regexpRules = [...(i18n.cli.regexp || []), ...(i18n.public.regexp || [])];
    const { install, download, binary } = {
        'zh-CN': { install: '安装', download: '下载', binary: '二进制' },
        'zh-TW': { install: '安裝', download: '下載', binary: '二進位檔' },
    }[lang];
    const resolve = source => translate(dict, regexpRules, source);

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

    test(`${fileName} translates the install method options`, () => {
        // 安装方式下拉列表（a.install-option）共用一条正则规则：
        // "<系统> — <详情>" → "<系统>——<详情>"，发行版名与文件名保持原文，
        // 只本地化动作词、括号与并列逗号。
        assertTranslationTable(resolve, {
            'Linux — apt (Debian, Ubuntu)': 'Linux——apt（Debian、Ubuntu）',
            'Linux — dnf (Fedora, RHEL)': 'Linux——dnf（Fedora、RHEL）',
            'Linux — zypper (openSUSE, SUSE)': 'Linux——zypper（openSUSE、SUSE）',
            'macOS — Download binary': `macOS——${download}${binary}`,
            'Windows — Download MSI': `Windows——${download} MSI`,
            'Linux — Download .deb': `Linux——${download} .deb`,
            'Linux — Download .rpm': `Linux——${download} .rpm`,
            'Linux — Download .tar.gz': `Linux——${download} .tar.gz`,
        }, `${fileName} 安装方式译文不符`);

        // 词库未列出详情的系统选项同样统一破折号，不留半角分隔
        assert.equal(resolve('macOS — Homebrew'), 'macOS——Homebrew');
    });

    test(`${fileName} translates the selected install method label`, () => {
        // 选定安装方式后，安装栏标题会替换成该选项的 data-label，
        // 它们不在安装方式那条规则里，需要单独收录。
        assertTranslationTable(resolve, {
            'Install with WinGet': `使用 WinGet ${install}`,
            'Install with Homebrew': `使用 Homebrew ${install}`,
            'Install on Debian/Ubuntu': `在 Debian/Ubuntu 上${install}`,
            'Install on Fedora/RHEL': `在 Fedora/RHEL 上${install}`,
            'Install on openSUSE/SUSE': `在 openSUSE/SUSE 上${install}`,
            'Download for macOS': `${download} macOS 版`,
            'Download for Windows': `${download} Windows 版`,
            'Download .deb': `${download} .deb`,
            'Download .rpm': `${download} .rpm`,
            'Download .tar.gz': `${download} .tar.gz`,
        }, `${fileName} 安装栏标题译文不符`);
    });
}
