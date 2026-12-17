'use strict';

const test = require('node:test');

const { assertChineseTranslation, loadCliGlossary, loadCliNormalizer } = require('./cli.cjs');

// 每个词库对应一个脚本：查找行为（尤其是标点归一化）以该脚本的实现为准。
const CLI_VARIANTS = [
    ['locals.js', 'zh-CN', 'main.user.js'],
    ['locals_zh-TW.js', 'zh-TW', 'main_zh-TW.user.js'],
    ['locals(greasyfork).js', 'zh-CN', 'main(greasyfork).user.js'],
];

/**
 * 为三套 CLI 词库注册同一组存档页文案用例。
 *
 * @param {{title: string, missingMessage: string, sources: string[]}} suite 用例标题、缺译说明与原文列表
 */
function testCliArchiveTranslations({ title, missingMessage, sources }) {
    for (const [fileName, lang, scriptFileName] of CLI_VARIANTS) {
        const { dict } = loadCliGlossary(fileName, lang);
        const normalize = loadCliNormalizer(scriptFileName);

        test(`${fileName} ${title}`, () => {
            for (const source of sources) {
                assertChineseTranslation(dict, source, `${fileName} ${missingMessage}`, normalize);
            }
        });
    }
}

module.exports = { CLI_VARIANTS, testCliArchiveTranslations };
