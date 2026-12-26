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

test('邮箱设置页保留验证地址，并提示按邮件说明完成验证', () => {
    const page = loadLocale('locals.js', 'zh-CN')['settings/emails'];
    const email = 'alice+git@example.org';
    const message = `We sent a verification email to ${email}. Please follow the instructions in it.`;
    assert.equal(translateWithRules(message, page.regexp),
        `我们已向 ${email} 发送验证邮件，请按照邮件中的说明完成验证。`);
    assert.equal(page.static['We sent a verification email to'], '我们已发送验证邮件至');
    assert.equal(page.static['. Please follow the instructions in it.'], '。请按照邮件中的说明完成验证。');
    assert.equal(translateWithRules('Note: ' + message, page.regexp), 'Note: ' + message);
});
