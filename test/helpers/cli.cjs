'use strict';

const assert = require('node:assert/strict');

const { loadI18N } = require('./load-config.cjs');
const { loadFunction } = require('./user-script.cjs');

/** 忽略标点、箭头与空白差异，仅按词元比较。 */
const stripPunctuation = text => text.replace(/[.!?,:;→]/g, '').replace(/\s+/g, ' ').trim();

/**
 * CLI 页面使用的词库：静态词条合并公共与 CLI 两段，正则规则按「页面前、公共后」排好。
 *
 * @param {string} fileName 词库文件名
 * @param {string} lang 语言键
 * @returns {{dict: Record<string, string>, regexpRules: Array<[RegExp, string|Function]>}} 词库与规则
 */
function loadCliGlossary(fileName, lang) {
    const i18n = loadI18N(fileName)[lang];

    return {
        dict: { ...i18n.public.static, ...i18n.cli.static },
        regexpRules: [...(i18n.cli.regexp || []), ...(i18n.public.regexp || [])],
    };
}

/**
 * 取出脚本里的 normalizeCliLookupText，词库回退匹配以运行时实现为准。
 *
 * @param {string} fileName 脚本文件名
 * @returns {(text: string) => string} 归一化函数
 */
function loadCliNormalizer(fileName) {
    return loadFunction(fileName, '    function normalizeCliLookupText(text) {');
}

/**
 * 静态词典查找：先精确匹配，未命中再按归一化后的键回退匹配。
 *
 * @param {object} dict 合并后的静态词库
 * @param {string} source 页面上的原文
 * @param {(text: string) => string} [normalize] 归一化函数，默认忽略标点与空白
 * @returns {string|undefined} 译文，未命中时为 undefined
 */
function lookupStatic(dict, source, normalize = stripPunctuation) {
    return dict[source]
        ?? Object.entries(dict).find(([key]) => normalize(key) === normalize(source))?.[1];
}

/**
 * 断言词库为某条原文提供了本地化译文（只要求是中文，不比对具体措辞）。
 *
 * @param {object} dict 合并后的静态词库
 * @param {string} source 页面上的原文
 * @param {string} missingMessage 缺少译文时的失败说明（不含原文本身）
 * @param {(text: string) => string} [normalize] 归一化函数，须与运行时查找一致
 */
function assertChineseTranslation(dict, source, missingMessage, normalize) {
    const translated = lookupStatic(dict, source, normalize);

    assert.equal(typeof translated, 'string', `${missingMessage}：${source}`);
    assert.notEqual(translated, source, `${source} 的译文不应与原文相同`);
    assert.match(translated, /[\u4e00-\u9fa5]/, `${source} 的译文应为中文`);
}

/**
 * 取出脚本里的 applyCliPunctuation，连同它依赖的页面上下文桩。
 *
 * @param {string} fileName 脚本文件名
 * @returns {(source: string, text: string) => string} 标点回填函数
 */
function loadApplyPunctuation(fileName) {
    return loadFunction(fileName, '    function applyCliPunctuation(source, text) {', {
        page: 'cli',
        State: { pageConfig: { currentPageType: 'cli' } },
    });
}

module.exports = {
    stripPunctuation,
    loadCliGlossary,
    loadCliNormalizer,
    lookupStatic,
    assertChineseTranslation,
    loadApplyPunctuation,
};
