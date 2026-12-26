// 词条回归：成就历史、贡献者时间段、提交菜单底部、仪表板 Copilot 输入框文案。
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

test('Simplified Chinese contributor periods use the page-specific full phrase rule', () => {
    const locale = loadLocale('locals.js', 'zh-CN');
    const rules = locale['repository/graphs/contributors'].regexp;

    assert.equal(translateWithRules('Last 6 months', rules), '最后 6 个月');
    assert.equal(translateWithRules('Last 12 months', rules), '最后 12 个月');
    assert.equal(translateWithRules('Last 24 months', rules), '最后 24 个月');
});

test('Traditional Chinese contributor periods use the page-specific full phrase rule', () => {
    const locale = loadLocale('locals_zh-TW.js', 'zh-TW');
    const rules = locale['repository/graphs/contributors'].regexp;

    assert.equal(translateWithRules('Last 6 months', rules), '最後 6 個月');
    assert.equal(translateWithRules('Last 12 months', rules), '最後 12 個月');
    assert.equal(translateWithRules('Last 24 months', rules), '最後 24 個月');
});

for (const [fileName, localeName, expected] of [
    ['locals.js', 'zh-CN', '查看所有用户的提交'],
    ['locals(greasyfork).js', 'zh-CN', '查看所有用户的提交'],
    ['locals_zh-TW.js', 'zh-TW', '查看所有用戶的提交'],
]) {
    test(`${fileName} retains the commits menu footer translation`, () => {
        const locale = loadLocale(fileName, localeName);

        assert.equal(
            locale['repository/commit'].static['View commits for all users'],
            expected,
        );
    });
}

test('仪表板词库收录完整 Copilot 无障碍名称', () => {
    const locale = loadLocale('locals.js', 'zh-CN');
    assert.equal(
        locale['page-dashboard'].static['Ask anything or type @ to add context with Copilot'],
        '询问任何问题或输入 @ 以通过 Copilot 添加上下文',
    );
    // 旧短文案仍在，避免回退
    assert.equal(
        locale['page-dashboard'].static['Ask anything or type @ to add context'],
        '询问任何问题或输入 @ 来添加上下文',
    );
});

test('安全页面词库翻译完整的 detekt 配置错误提示', () => {
    const entries = loadLocale('locals.js', 'zh-CN')['repository/security'].static;

    assert.equal(entries['Code scanning configuration error'], '代码扫描配置错误');
    assert.equal(entries['Code scanning configuratierror'], '代码扫描配置错误');
    assert.equal(entries['detekt is reporting errors.'], 'detekt 报告了错误。');
    assert.equal(entries['detekt is reporting errors. Check the'], 'detekt 报告了错误。检查');
    assert.equal(
        entries['detekt is reporting errors. Check the status page for help.'],
        'detekt 报告了错误。请查看状态页以获取帮助。',
    );
});

test('成就历史区分访问状态、首次赞助和第几次达成里程碑', () => {
    const entries = loadLocale('locals.js', 'zh-CN')['page-profile/achievements'].static;
    assert.equal(entries['inaccessible'], '无法访问');
    assert.equal(entries['1st sponsorship'], '首次赞助');

    for (const [ordinal, count] of [['2nd', 2], ['16th', 16], ['128th', 128], ['1024th', 1024]]) {
        assert.equal(entries[`${ordinal} pull request merged`], `第 ${count} 个拉取请求已合并`);
    }
    for (const [ordinal, count] of [['2nd', 2], ['8th', 8], ['16th', 16], ['32nd', 32]]) {
        assert.equal(entries[`${ordinal} accepted answer`], `第 ${count} 个回答被采纳`);
    }
});
