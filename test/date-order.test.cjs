const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const repoRoot = path.join(__dirname, '..');

function loadLocale(fileName, localeName) {
    const filePath = path.join(repoRoot, fileName);
    const context = vm.createContext({});
    vm.runInContext(fs.readFileSync(filePath, 'utf8'), context, { filename: filePath });
    return context.I18N[localeName];
}

function translateWithRules(text, rules) {
    for (const [pattern, replacement] of rules) {
        const result = text.replace(pattern, replacement);
        if (result !== text) return result;
    }
    return text;
}

test('公共词条和嵌入句子的日期均按年月日、星期排列', () => {
    const common = loadLocale('locals.js', 'zh-CN').public;
    for (const rules of [common.regexp, common['time-regexp']]) {
        for (const [text, expected] of [
            ['Sunday, 4 Jul 2021', '2021年7月4日，周日'],
            ['on Tue, Nov 9 2021', '2021年11月9日，周二'],
            ['January 26 – March 19', '1月26日 – 3月19日'],
            ['30 Dec 2020', '2020年12月30日'],
            ['March 19th.', '3月19日.'],
            ['May 2024', '2024年5月'],
            ['May I help?', 'May I help?'],
            ['ProjectMar 19', 'ProjectMar 19'],
        ]) assert.equal(translateWithRules(text, rules), expected, text);
    }
    assert.equal(translateWithRules('Updated on Jul 4', common.regexp), '更新于 7月4日');
    assert.equal(translateWithRules('Joined on Jul 4, 2023', common.regexp), '加入于 2023年7月4日');
    assert.equal(translateWithRules('Commits on Jul 4, 2023', common.regexp), '提交于 2023年7月4日');
});
