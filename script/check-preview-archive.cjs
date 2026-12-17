#!/usr/bin/env node
'use strict';

/**
 * 提交前检查：拦下把存档预览开关改成 true 的提交。
 *
 * 三种用法：
 *   node script/check-preview-archive.cjs               # 检查暂存区（pre-commit 钩子用）
 *   node script/check-preview-archive.cjs --base <ref>  # 检查 <ref>..HEAD 区间（CI 用）
 *   node script/check-preview-archive.cjs --all         # 审计工作区全部 *.user.js
 *
 * 取文件完整内容，用 acorn 解析成 AST，再看 PREVIEW_ARCHIVE 这个属性或变量实际
 * 被赋成了什么：只有字面量 true 才拦。注释、字符串里的同样字样，以及 === 之类
 * 的比较，都不影响判断。钩子能被 git commit --no-verify 跳过，CI 用 --base 兜底。
 *
 * 依赖 acorn（仓库根目录的 devDependency）：先执行一次 npm install。
 */

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');

let acorn;

try {
    acorn = require('acorn');
} catch {
    // 作为 CLI 运行时由 main 提示并放行；被测试 require 时不要退出进程，
    // findOpenLines 会抛错，checkFile 按“无法解析”告警。
}

const OPTIONS = 'PREVIEW_ARCHIVE';

/**
 * 解析命令行参数。
 *
 * @param {string[]} argv 去掉 node 与脚本名后的参数
 * @returns {{base: string|null, all: boolean}} 基线引用 / 是否审计全部工作区脚本
 */
function parseArgs(argv) {
    const index = argv.indexOf('--base');

    return {
        base: index === -1 ? null : (argv[index + 1] || null),
        all: argv.includes('--all'),
    };
}

/**
 * 执行 git 命令并返回标准输出。
 *
 * @param {string[]} args git 参数
 * @returns {string} 标准输出
 */
function gitRun(args) {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/**
 * 取标识符名或字符串字面量的值。
 *
 * @param {object} node AST 节点
 * @returns {string|null} 名称；不是静态名字时返回 null
 */
function staticName(node) {
    if (!node) return null;
    if (node.type === 'Identifier') return node.name;
    if (node.type === 'Literal' && typeof node.value === 'string') return node.value;

    return null;
}

/**
 * 判断节点是否是布尔字面量 true。
 *
 * @param {object} node AST 节点
 * @returns {boolean} 是否为 true
 */
const isTrueLiteral = node => node?.type === 'Literal' && node.value === true;

/**
 * 解析源码，找出把开关赋成 true 的行号。
 *
 * @param {string} source 源码
 * @returns {number[]} 命中行号（升序、去重）
 * @throws {SyntaxError} 源码无法解析时
 */
function findOpenLines(source) {
    if (!acorn) throw new Error('未安装 acorn，无法解析源码（在仓库根目录执行 npm install 后生效）');

    // 遍历 AST，收集所有把开关赋成 true 的行号
    const lines = [];
    const stack = [(acorn.parse(source, {
            ecmaVersion: 'latest',
            sourceType: 'script',
            locations: true,
            // 用户脚本常见写法，放宽以免解析失败
            allowAwaitOutsideFunction: true,
            allowReturnOutsideFunction: true,
            allowImportExportEverywhere: true,
            allowHashBang: true,
        }))];

    while (stack.length > 0) {
        const node = stack.pop();

        if (!node || typeof node.type !== 'string') continue;

        // 判断节点是否「把开关赋成 true」：属性定义、变量声明、赋值三种写法
        let opens = false;

        switch (node.type) {
            case 'Property': // { PREVIEW_ARCHIVE: true } / { 'PREVIEW_ARCHIVE': true }
                opens = !node.computed && staticName(node.key) === OPTIONS && isTrueLiteral(node.value);
                break;
            case 'VariableDeclarator': // const PREVIEW_ARCHIVE = true
                opens = staticName(node.id) === OPTIONS && isTrueLiteral(node.init);
                break;
            case 'AssignmentExpression': // PREVIEW_ARCHIVE = true / CONFIG.PREVIEW_ARCHIVE = true
                opens = node.operator === '='
                    && isTrueLiteral(node.right)
                    && (staticName(node.left) === OPTIONS
                        || (node.left.type === 'MemberExpression' && staticName(node.left.property) === OPTIONS));
                break;
        }

        if (opens) lines.push(node.loc.start.line);

        for (const key of Object.keys(node)) {
            const value = node[key];

            if (Array.isArray(value)) {
                for (const item of value) {
                    if (item && typeof item.type === 'string') stack.push(item);
                }
            } else if (value && typeof value.type === 'string') {
                stack.push(value);
            }
        }
    }

    return [...new Set(lines)].sort((a, b) => a - b);
}

/**
 * 检查一个文件，返回打开开关的位置。
 *
 * @param {string} file 文件路径
 * @param {string|null} base 基线引用；为 null 时读暂存区
 * @param {boolean} [fromDisk] 直接读工作区文件（--all 模式）
 * @returns {{file: string, lines: number[]}|null} 命中信息；未命中或无法解析时返回 null
 */
function checkFile(file, base, fromDisk = false) {
    let source;

    try {
        source = fromDisk ? fs.readFileSync(file, 'utf8') : gitRun(['show', base ? `HEAD:${file}` : `:${file}`]);
    } catch (error) {
        console.warn(`⚠ 无法读取 ${file}，跳过：${error.message}`);
        return null;
    }

    let lines;

    try {
        lines = findOpenLines(source);
    } catch (error) {
        // 钩子只管开关；语法错误由作者自己处理，不该拿它卡住提交
        console.warn(`⚠ ${file} 无法解析（${error.message}），跳过开关检查`);
        return null;
    }

    return lines.length > 0 ? { file, lines } : null;
}

/**
 * 执行检查。
 *
 * @param {{base: string|null, all: boolean}} options 检查方式
 * @returns {number} 退出码
 */
function main({ base, all }) {
    if (!acorn) {
        console.warn('⚠ 未安装 acorn，跳过 PREVIEW_ARCHIVE 检查（在仓库根目录执行 npm install 后生效）');
        return 0;
    }

    let files;

    if (all) {
        // 审计模式：直接看工作区里的全部用户脚本，不需要 Git 仓库
        files = fs.readdirSync(process.cwd(), { withFileTypes: true })
            .filter(entry => entry.isFile() && entry.name.endsWith('.user.js'))
            .map(entry => entry.name)
            .sort();
    } else {
        try {
            files = gitRun((base
                ? ['diff', '--name-only', '--diff-filter=ACMR', '-z', base, 'HEAD', '--', '*.user.js']
                : ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z', '--', '*.user.js'])).split('\0').filter(Boolean);
        } catch (error) {
            if (base) {
                // CI 指定的基线解析不了，多半是配置写错，要立刻暴露
                console.error(`✖ 无法比对基线 ${base}：${String(error.stderr || error.message).trim()}`);
                return 1;
            }

            // 不在 Git 仓库里，或暂存区读不出来：放行，别在打包脚本里误伤
            console.warn('⚠ 未能读取暂存区，跳过 PREVIEW_ARCHIVE 检查');
            return 0;
        }
    }

    const hits = files.map(file => checkFile(file, base, all)).filter(Boolean);

    if (hits.length === 0) return 0;

    // 失败说明按模式区分：只有钩子是在拦提交，CI 与审计阶段提交已经存在或压根没有
    console.error(all || base
        ? '✖ 检查未通过：PREVIEW_ARCHIVE 不能以 true 留在用户脚本里'
        : '✖ 提交被拦下：PREVIEW_ARCHIVE 不能以 true 进入提交');
    for (const { file, lines } of hits) {
        console.error(`  ${file}:${lines.join(',')}`);
    }
    console.error('存档预览开关只用于本地调试，发行状态必须是 false。');
    console.error(all
        ? '请在本地执行 node script/toggle-preview-archive.cjs off 改回。'
        : base
            ? '请在本地执行 node script/toggle-preview-archive.cjs off 改回后重新提交。'
            : '确需提交开启状态时，用 git commit --no-verify 跳过本检查。');

    return 1;
}

module.exports = { parseArgs, checkFile, findOpenLines, main };

if (require.main === module) {
    process.exit(main(parseArgs(process.argv.slice(2))));
}
