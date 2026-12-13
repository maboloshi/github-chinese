'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { findOpenLines } = require('../script/check-preview-archive.cjs');

const ROOT = path.join(__dirname, '..');

const CONFIG_TRUE = 'const CONFIG = {\n    PREVIEW_ARCHIVE: true,\n};\n';
const CONFIG_FALSE = 'const CONFIG = {\n    PREVIEW_ARCHIVE: false,\n};\n';

/**
 * 建一个临时目录跑用例，结束后连目录一起删掉。
 *
 * @param {string} prefix 目录名前缀
 * @param {(dir: string) => void} run 用例体
 */
function withTempDir(prefix, run) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));

    try {
        run(dir);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

/**
 * 建一个临时仓库跑用例。
 *
 * @param {(repo: {dir: string, git: (...args: string[]) => {status: number|null, stdout: string, stderr: string}}) => void} run 用例体
 */
function withRepo(run) {
    withTempDir('github-chinese-hook-', dir => {
        const git = (...args) => {
            const res = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' });

            return { status: res.status, stdout: res.stdout || '', stderr: res.stderr || '' };
        };

        git('init', '-q');
        git('config', 'user.name', 'test');
        git('config', 'user.email', 'test@example.com');
        git('config', 'commit.gpgsign', 'false');

        run({ dir, git });
    });
}

/**
 * 写入并暂存文件。
 *
 * @param {string} dir 仓库目录
 * @param {(...args: string[]) => unknown} git 仓库命令
 * @param {Record<string, string>} files 文件名 → 内容
 */
function stageFiles(dir, git, files) {
    for (const [fileName, source] of Object.entries(files)) {
        fs.writeFileSync(path.join(dir, fileName), source);
        git('add', fileName);
    }
}

/**
 * 执行一条 git 命令并断言成功。
 *
 * @param {(...args: string[]) => {status: number|null, stderr: string}} git 仓库命令
 * @param {...string} args git 参数
 */
function gitOk(git, ...args) {
    const res = git(...args);

    assert.equal(res.status, 0, `git ${args.join(' ')} 失败：${res.stderr}`);
}

/**
 * 取 HEAD 的提交号。
 *
 * @param {(...args: string[]) => {stdout: string}} git 仓库命令
 * @returns {string} 提交号
 */
function head(git) {
    return git('rev-parse', 'HEAD').stdout.trim();
}

/**
 * 让临时仓库接上本仓库的 .githooks。
 *
 * @param {(...args: string[]) => unknown} git 仓库命令
 */
function useHooks(git) {
    git('config', 'core.hooksPath', path.join(ROOT, '.githooks'));
}

/**
 * 以指定目录为当前目录运行检查器。
 *
 * @param {string} dir 运行目录
 * @param {...string} args 额外命令行参数
 * @returns {{status: number|null, stdout: string, stderr: string}} 运行结果
 */
function runChecker(dir, ...args) {
    const res = spawnSync(process.execPath, [path.join(ROOT, 'script', 'check-preview-archive.cjs'), ...args], { cwd: dir, encoding: 'utf8' });

    return { status: res.status, stdout: res.stdout || '', stderr: res.stderr || '' };
}

/**
 * 断言检查器拦下了提交。
 *
 * @param {{status: number|null, stderr: string}} result 运行结果
 * @param {{file?: string, line?: number, reason?: string}} [expected] 命中文件、行号与失败说明
 */
function assertBlocked({ status, stderr }, { file, line, reason = '检查器应以非零退出码拦下这次提交' } = {}) {
    assert.equal(status, 1, reason);
    assert.match(stderr, /PREVIEW_ARCHIVE/, '应说明是哪个开关拦下的');
    if (file) assert.ok(stderr.includes(file), `应列出命中的文件 ${file}：${stderr}`);
    if (line !== undefined) assert.ok(stderr.includes(`${file}:${line}`), `应指出 ${file}:${line}：${stderr}`);
}

/**
 * 断言检查器放行。
 *
 * @param {{status: number|null}} result 运行结果
 * @param {string} [reason] 失败说明
 */
function assertAllowed({ status }, reason = '不该拦下这次提交') {
    assert.equal(status, 0, reason);
}

/**
 * 按用例表生成测试。
 *
 * @param {Array<{title: string, seeded?: Record<string, string>, commitArgs?: string[], staged: Record<string, string>, file?: string, line?: number, reason?: string}>} cases 用例表
 * @param {boolean} [blocked] 是否期望被拦下
 */
function stagedCases(cases, blocked = false) {
    for (const { title, seeded, commitArgs = [], staged, file, line, reason } of cases) {
        test(title, () => {
            withRepo(({ dir, git }) => {
                if (seeded) {
                    stageFiles(dir, git, seeded);
                    gitOk(git, 'commit', '-m', '基线', ...commitArgs);
                }

                stageFiles(dir, git, staged);

                const result = runChecker(dir);

                if (blocked) {
                    assertBlocked(result, { file: file || Object.keys(staged)[0], line, reason });
                } else {
                    assertAllowed(result, reason);
                }
            });
        });
    }
}

/**
 * 按「源码 → 命中行号」用例表直接验证解析结果。
 *
 * @param {Array<{title: string, source: string, lines: number[]}>} cases 用例表
 */
function parseCases(cases) {
    for (const { title, source, lines } of cases) {
        test(title, () => {
            assert.deepEqual(findOpenLines(source), lines);
        });
    }
}

/** 解析结果：源码里哪些行真的把开关赋成了 true。 */
parseCases([
    {
        title: '解析：CONFIG 里的 PREVIEW_ARCHIVE: true 命中第 2 行',
        source: CONFIG_TRUE,
        lines: [2],
    },
    {
        title: '解析：脚本级 PREVIEW_ARCHIVE = true 命中第 1 行',
        source: 'const PREVIEW_ARCHIVE = true; // 仅供开发调试\n',
        lines: [1],
    },
    {
        title: '解析：压成一行的 CONFIG 也能命中',
        source: "const CONFIG = { LANG: 'zh-CN', PREVIEW_ARCHIVE: true };\n",
        lines: [1],
    },
    {
        title: '解析：给已有属性赋值 true 命中赋值所在行',
        source: 'const CONFIG = { PREVIEW_ARCHIVE: false };\nCONFIG.PREVIEW_ARCHIVE = true;\n',
        lines: [2],
    },
    {
        title: '解析：键名与冒号之间夹注释、跨行写法同样命中',
        source: 'const CONFIG = {\n    PREVIEW_ARCHIVE /* 开关 */\n        : true,\n};\n',
        lines: [2],
    },
    {
        title: "解析：字符串键名 'PREVIEW_ARCHIVE' 也算",
        source: "const CONFIG = {\n    'PREVIEW_ARCHIVE': true,\n};\n",
        lines: [2],
    },
    {
        title: '解析：多处置 true 时按行号升序返回',
        source: 'const CONFIG = { PREVIEW_ARCHIVE: true };\nCONFIG.PREVIEW_ARCHIVE = true;\n',
        lines: [1, 2],
    },
    {
        title: '解析：注释与字符串里提到 PREVIEW_ARCHIVE: true 不命中',
        source: [
            '// 开发者可以把 PREVIEW_ARCHIVE: true 打开来看存档页',
            '/* const PREVIEW_ARCHIVE = true; 默认关闭 */',
            "const tip = 'PREVIEW_ARCHIVE: true 仅供调试';",
            'const msg = `PREVIEW_ARCHIVE = true`;',
            CONFIG_FALSE,
        ].join('\n'),
        lines: [],
    },
    {
        title: '解析：比较 PREVIEW_ARCHIVE === true 不命中',
        source: `${CONFIG_FALSE}if (CONFIG.PREVIEW_ARCHIVE === true) { run(); }\n`,
        lines: [],
    },
    {
        title: "解析：字符串值 'true' 不算打开开关",
        source: "const CONFIG = { PREVIEW_ARCHIVE: 'true' };\n",
        lines: [],
    },
]);

test('解析：语法错误直接抛出，由检查器决定是否放行', () => {
    assert.throws(() => findOpenLines('const CONFIG = { PREVIEW_ARCHIVE: true \n'), SyntaxError);
});

/** 会被拦下的写法。 */
stagedCases([
    {
        title: '暂存 CONFIG 里的 PREVIEW_ARCHIVE: true 时拦下并报出行号',
        staged: { 'main.user.js': CONFIG_TRUE },
        line: 2,
    },
    {
        title: '暂存 greasyfork 变体的脚本级 PREVIEW_ARCHIVE = true 时同样拦下',
        staged: { 'main(greasyfork).user.js': 'const PREVIEW_ARCHIVE = true; // 仅供开发调试\n' },
    },
    {
        title: '已提交 false 的脚本改成 true 再暂存时拦下',
        // 真实场景：发行状态已经是 false，调试时临时改开，忘了改回就提交
        seeded: { 'main.user.js': CONFIG_FALSE },
        staged: { 'main.user.js': CONFIG_TRUE },
    },
    {
        title: '文件里遗留的 true 在本次提交时也要清掉',
        // 历史里已经混进 true 时，后续提交不能带着它过关
        seeded: { 'main.user.js': CONFIG_TRUE },
        commitArgs: ['--no-verify'],
        staged: { 'main.user.js': `${CONFIG_TRUE}// 只改注释\n` },
    },
], true);

/** 应当放行的写法。 */
stagedCases([
    {
        title: '暂存后开关仍是 false 时放行',
        staged: {
            'main.user.js': CONFIG_FALSE,
            'main(greasyfork).user.js': 'const PREVIEW_ARCHIVE = false; // 仅供开发调试\n',
        },
    },
    {
        title: '没有暂存改动时放行',
        staged: {},
    },
    {
        title: '.gitignore 之类的非脚本改动不受影响',
        staged: { '.gitignore': 'PREVIEW_ARCHIVE: true\n' },
        reason: '只有 *.user.js 里的开关才算',
    },
    {
        title: '撤销改开、把开关改回 false 的 diff 放行',
        seeded: { 'main.user.js': CONFIG_TRUE },
        commitArgs: ['--no-verify'],
        staged: { 'main.user.js': CONFIG_FALSE },
        reason: '改回 false 属于修复，不该拦',
    },
]);

test('脚本本身语法有误时只告警，不拦提交', () => {
    // 钩子只管开关；语法错误是作者自己的事，不该拿它卡住提交
    withRepo(({ dir, git }) => {
        stageFiles(dir, git, { 'main.user.js': 'const CONFIG = { PREVIEW_ARCHIVE: true \n' });

        const result = runChecker(dir);

        assertAllowed(result, '解析失败时放行');
        assert.match(result.stderr, /解析|parse/i, '应说明跳过检查的原因');
    });
});

test('pre-commit 钩子拦下带 true 的提交且不留提交记录', () => {
    withRepo(({ dir, git }) => {
        useHooks(git);
        stageFiles(dir, git, { 'main.user.js': CONFIG_TRUE });

        const commit = git('commit', '-m', '把开关改成 true');

        assert.notEqual(commit.status, 0, '提交应被钩子拒绝');
        assert.match(commit.stderr + commit.stdout, /PREVIEW_ARCHIVE/);
        assert.notEqual(git('rev-parse', '--verify', 'HEAD').status, 0, '被拦下的提交不应进入历史');
    });
});

test('pre-commit 钩子放行普通提交', () => {
    assert.ok(fs.existsSync(path.join(ROOT, '.githooks', 'pre-commit')), '先要存在 .githooks/pre-commit，这条才有意义');

    withRepo(({ dir, git }) => {
        useHooks(git);
        stageFiles(dir, git, { 'main.user.js': CONFIG_FALSE });

        const commit = git('commit', '-m', '正常改动');

        assert.equal(commit.status, 0, `提交应成功：${commit.stderr}`);
        assert.match(git('log', '--oneline').stdout, /正常改动/);
    });
});

// core.hooksPath 是本机配置、不进版本库，新克隆要先装一次。没装就跳过，
// 免得这条在全新克隆和 CI 上永远红；装好后它才真正检查本仓库已接上钩子。
const hooksPath = (spawnSync('git', ['-C', ROOT, 'config', '--get', 'core.hooksPath'], { encoding: 'utf8' }).stdout || '').trim();

test('本仓库已启用 .githooks', { skip: hooksPath === '.githooks' ? false : '未配置 core.hooksPath，执行 git config core.hooksPath .githooks 后重跑' }, () => {
    assert.equal(hooksPath, '.githooks');
    assert.ok(fs.existsSync(path.join(ROOT, '.githooks', 'pre-commit')), '.githooks/pre-commit 应存在');
});

test('--base 检查区间内的改动，不需暂存', () => {
    // CI 里没有暂存区：以基线提交为界，检查这段区间改过的 *.user.js
    withRepo(({ dir, git }) => {
        stageFiles(dir, git, { 'main.user.js': CONFIG_FALSE });
        gitOk(git, 'commit', '-m', '基线');
        const base = head(git);

        fs.writeFileSync(path.join(dir, 'main.user.js'), CONFIG_TRUE);
        gitOk(git, 'commit', '-am', '把开关改开', '--no-verify');

        const result = runChecker(dir, '--base', base);

        assertBlocked(result, { file: 'main.user.js', reason: '区间里改开的文件应被拦下' });
        assert.match(result.stderr, /检查未通过/, 'CI 阶段提交已经存在，说「提交被拦下」不合事实');
        assert.doesNotMatch(result.stderr, /提交被拦下/);
    });
});

test('--base 只看 HEAD 的内容，不受暂存区与未提交改动影响', () => {
    withRepo(({ dir, git }) => {
        stageFiles(dir, git, { 'main.user.js': CONFIG_FALSE });
        gitOk(git, 'commit', '-m', '基线');

        // 本地把开关改开并暂存：CI 检出的提交本身仍是关闭状态，不该拦
        fs.writeFileSync(path.join(dir, 'main.user.js'), CONFIG_TRUE);
        git('add', 'main.user.js');

        assertAllowed(runChecker(dir, '--base', head(git)));
    });
});

test('--base 区间内没碰过用户脚本时放行', () => {
    withRepo(({ dir, git }) => {
        stageFiles(dir, git, { 'main.user.js': CONFIG_TRUE });
        gitOk(git, 'commit', '-m', '历史遗留的发行状态', '--no-verify');

        fs.writeFileSync(path.join(dir, 'README.md'), '# 只改文档\n');
        gitOk(git, 'add', 'README.md');
        gitOk(git, 'commit', '-m', '文档');

        assertAllowed(runChecker(dir, '--base', head(git)), '区间里没有 *.user.js 的改动');
    });
});

test('--base 基线解析不了时明确报错', () => {
    // CI 配置写错要立刻暴露，不能静默放过
    withRepo(({ dir, git }) => {
        stageFiles(dir, git, { 'main.user.js': CONFIG_FALSE });
        gitOk(git, 'commit', '-m', '基线');

        const { status, stderr } = runChecker(dir, '--base', 'no-such-ref');

        assert.equal(status, 1);
        assert.match(stderr, /no-such-ref/);
    });
});

test('--all 审计工作区里的全部用户脚本', () => {
    withRepo(({ dir, git }) => {
        stageFiles(dir, git, { 'main.user.js': CONFIG_FALSE });
        gitOk(git, 'commit', '-m', '基线');

        // 历史里留着 true、当前也没改回来：没有基线可比时就是这种局面
        fs.writeFileSync(path.join(dir, 'main.user.js'), CONFIG_TRUE);

        const result = runChecker(dir, '--all');

        assertBlocked(result, { file: 'main.user.js' });
        assert.match(result.stderr, /检查未通过/, '审计模式没有「提交」可拦，别沿用钩子的措辞');
        assert.doesNotMatch(result.stderr, /提交被拦下/);
    });
});

test('--all 不需要 Git 仓库，直接看工作区文件', () => {
    withTempDir('github-chinese-audit-', dir => {
        fs.writeFileSync(path.join(dir, 'main.user.js'), CONFIG_FALSE);
        fs.writeFileSync(path.join(dir, 'other.user.js'), 'const X = 1;\n');
        assertAllowed(runChecker(dir, '--all'), '全为 false 时放行');

        fs.writeFileSync(path.join(dir, 'main.user.js'), CONFIG_TRUE);
        assertBlocked(runChecker(dir, '--all'), { file: 'main.user.js', reason: '没有 Git 仓库也该能发现改开的开关' });
    });
});

