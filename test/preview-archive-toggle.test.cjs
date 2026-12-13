'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const TOGGLE = path.join(__dirname, '..', 'script', 'toggle-preview-archive.cjs');

/**
 * 建一个放脚本的临时目录，结束后删掉。
 *
 * @param {Record<string, string>} files 文件名 → 内容
 * @param {(dir: string) => void} run 用例体
 */
function withDir(files, run) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'github-chinese-toggle-'));

    try {
        for (const [name, content] of Object.entries(files)) {
            fs.writeFileSync(path.join(dir, name), content);
        }

        run(dir);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

/**
 * 运行开关脚本。
 *
 * @param {string} dir 脚本目录
 * @param {...string} args 命令行参数
 * @returns {{status: number|null, stdout: string, stderr: string}} 运行结果
 */
function runToggle(dir, ...args) {
    const res = spawnSync(process.execPath, [TOGGLE, ...args, '--dir', dir], { encoding: 'utf8' });

    return { status: res.status, stdout: res.stdout || '', stderr: res.stderr || '' };
}

/**
 * 读取文件文本。
 *
 * @param {string} dir 目录
 * @param {string} name 文件名
 * @returns {string} 内容
 */
const read = (dir, name) => fs.readFileSync(path.join(dir, name), 'utf8');

const CONFIG_MAIN = "const CONFIG = {\n    LANG: 'zh-CN',\n    PREVIEW_ARCHIVE: false, // 仅供开发调试\n};\n";
const GREASYFORK = "const PREVIEW_ARCHIVE = false; // 仅供开发调试\n";
const GREASYFORK_ON = "const PREVIEW_ARCHIVE = true; // 仅供开发调试\n";
const CONFIG_ON = "const CONFIG = {\n    LANG: 'zh-CN',\n    PREVIEW_ARCHIVE: true, // 仅供开发调试\n};\n";

test('on 把两种写法都改成 true', () => {
    withDir({ 'main.user.js': CONFIG_MAIN, 'main(greasyfork).user.js': GREASYFORK }, dir => {
        const { status } = runToggle(dir, 'on');

        assert.equal(status, 0);
        assert.equal(read(dir, 'main.user.js'), CONFIG_ON);
        assert.equal(read(dir, 'main(greasyfork).user.js'), GREASYFORK_ON);
    });
});

test('off 改回 false', () => {
    withDir({ 'main.user.js': CONFIG_ON, 'main(greasyfork).user.js': GREASYFORK_ON }, dir => {
        assert.equal(runToggle(dir, 'off').status, 0);
        assert.equal(read(dir, 'main.user.js'), CONFIG_MAIN);
        assert.equal(read(dir, 'main(greasyfork).user.js'), GREASYFORK);
    });
});

test('只改布尔字面量，注释、缩进与缩进外的空白原样保留', () => {
    const source = "const CONFIG = {\n\t// PREVIEW_ARCHIVE: false 是发行状态\n\tPREVIEW_ARCHIVE: false, /* 尾注释 */\n};\n";
    withDir({ 'main.user.js': source }, dir => {
        runToggle(dir, 'on');

        assert.equal(read(dir, 'main.user.js'), source.replace('PREVIEW_ARCHIVE: false,', 'PREVIEW_ARCHIVE: true,'));
    });
});

test('CRLF 文件改完仍是 CRLF', () => {
    const source = 'const CONFIG = {\r\n    PREVIEW_ARCHIVE: false,\r\n};\r\n';
    withDir({ 'main.user.js': source }, dir => {
        runToggle(dir, 'on');

        const after = read(dir, 'main.user.js');

        assert.equal(after, 'const CONFIG = {\r\n    PREVIEW_ARCHIVE: true,\r\n};\r\n');
        assert.equal(after.includes('\n') && !after.includes('\r\n'), false, '不应出现裸 LF');
    });
});

test('已是目标值时保持原样并说明', () => {
    withDir({ 'main.user.js': CONFIG_ON }, dir => {
        const { status, stdout } = runToggle(dir, 'on');

        assert.equal(status, 0);
        assert.equal(read(dir, 'main.user.js'), CONFIG_ON);
        assert.match(stdout, /无需修改|已是/, '应说明没有改动');
    });
});

test('status 列出每个文件与当前值', () => {
    withDir({ 'main.user.js': CONFIG_ON, 'main(greasyfork).user.js': GREASYFORK }, dir => {
        const { status, stdout } = runToggle(dir, 'status');

        assert.equal(status, 0);
        assert.match(stdout, /main\.user\.js: true/);
        assert.match(stdout, /main\(greasyfork\)\.user\.js: false/);
    });
});

test('没有开关的文件被跳过，不影响其余文件', () => {
    withDir({ 'main.user.js': CONFIG_MAIN, 'other.user.js': 'const X = 1;\n' }, dir => {
        const { status, stdout } = runToggle(dir, 'on');

        assert.equal(status, 0);
        assert.equal(read(dir, 'other.user.js'), 'const X = 1;\n', '无关文件不该被动');
        assert.equal(read(dir, 'main.user.js'), CONFIG_ON);
        assert.match(stdout, /main\.user\.js/);
    });
});

test('语法有误的文件只告警，退出码非零提醒改动不完整', () => {
    withDir({ 'main.user.js': 'const CONFIG = { PREVIEW_ARCHIVE: false\n' }, dir => {
        const { status, stderr } = runToggle(dir, 'on');

        assert.equal(status, 1);
        assert.match(stderr, /main\.user\.js/);
    });
});

test('参数缺失时打印用法并以非零码退出', () => {
    withDir({ 'main.user.js': CONFIG_MAIN }, dir => {
        const { status, stderr } = runToggle(dir);

        assert.notEqual(status, 0);
        assert.match(stderr + runToggle(dir, 'bogus').stderr, /on.*off.*status|用法/);
    });
});

test('本仓库四个脚本都有且只有一个开关', () => {
    const root = path.join(__dirname, '..');
    const scripts = fs.readdirSync(root).filter(name => name.endsWith('.user.js'));

    const counts = scripts.map(name => {
        const matches = read(root, name).match(/PREVIEW_ARCHIVE\s*[:=]\s*(?:true|false)/g) || [];

        return `${name}=${matches.length}`;
    });

    assert.deepEqual(counts.filter(c => !c.endsWith('=1')), [], `每个脚本应恰有一处开关：${counts.join(', ')}`);
});

test('命令行解析：不带 --dir 时命令仍能被识别', () => {
    // 回归：默认目录时曾把第一个参数当成 --dir 的值吞掉，导致直接报用法
    const { parseArgs } = require('../script/toggle-preview-archive.cjs');

    assert.equal(parseArgs(['on']).command, 'on');
    assert.equal(parseArgs(['status']).command, 'status');
    assert.equal(parseArgs(['on']).dir, path.join(__dirname, '..'));
});

test('命令行解析：--dir 在命令前后都能用', () => {
    const { parseArgs } = require('../script/toggle-preview-archive.cjs');

    assert.deepEqual(parseArgs(['on', '--dir', '/tmp/x']), { command: 'on', dir: path.resolve('/tmp/x') });
    assert.deepEqual(parseArgs(['--dir', '/tmp/x', 'off']), { command: 'off', dir: path.resolve('/tmp/x') });
});

test('命令行解析：缺少命令时返回 null', () => {
    const { parseArgs } = require('../script/toggle-preview-archive.cjs');

    assert.equal(parseArgs([]).command, null);
    assert.equal(parseArgs(['--dir', '/tmp/x']).command, null);
});
