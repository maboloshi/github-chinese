#!/usr/bin/env node
'use strict';

/**
 * 提交前检查：拦下把存档预览开关改成 true 的提交。
 *
 * 供 .githooks/pre-commit 调用，也可手动执行。取暂存区里 *.user.js 的完整内容，
 * 用 acorn 解析成 AST，再看 PREVIEW_ARCHIVE 这个属性或变量实际被赋成了什么：
 * 只有字面量 true 才拦。注释、字符串里的同样字样，以及 === 之类的比较，都不
 * 影响判断。确需提交开启状态时，用 git commit --no-verify 跳过。
 *
 * 依赖 acorn（仓库根目录的 devDependency）：提交前先执行一次 npm install。
 */

const { execFileSync } = require('node:child_process');

let acorn;

try {
    acorn = require('acorn');
} catch {
    // 作为 CLI 运行时由 main 提示并放行；被测试 require 时不要退出进程，
    // findOpenLines 会抛错，checkFile 按“无法解析”告警。
}

const OPTIONS = 'PREVIEW_ARCHIVE';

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
 * 检查一个暂存文件，返回打开开关的位置。
 *
 * @param {string} file 文件路径
 * @returns {{file: string, lines: number[]}|null} 命中信息；未命中或无法解析时返回 null
 */
function checkFile(file) {
    let source;

    try {
        source = gitRun(['show', `:${file}`]);
    } catch (error) {
        console.warn(`⚠ 无法读取 ${file} 的暂存内容，跳过：${error.message}`);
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
 * @returns {number} 退出码
 */
function main() {
    if (!acorn) {
        console.warn('⚠ 未安装 acorn，跳过 PREVIEW_ARCHIVE 检查（在仓库根目录执行 npm install 后生效）');
        return 0;
    }

    let files;

    try {
        files = gitRun(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z', '--', '*.user.js']).split('\0').filter(Boolean);
    } catch {
        // 不在 Git 仓库里，或暂存区读不出来：放行，别在打包脚本里误伤
        console.warn('⚠ 未能读取暂存区，跳过 PREVIEW_ARCHIVE 检查');
        return 0;
    }

    const hits = files.map(checkFile).filter(Boolean);

    if (hits.length === 0) return 0;

    console.error('✖ 提交被拦下：PREVIEW_ARCHIVE 不能以 true 进入提交');
    for (const { file, lines } of hits) {
        console.error(`  ${file}:${lines.join(',')}`);
    }
    console.error('存档预览开关只用于本地调试，发行状态必须是 false。');
    console.error('确需提交开启状态时，用 git commit --no-verify 跳过本检查。');

    return 1;
}

module.exports = { checkFile, findOpenLines, main };

if (require.main === module) {
    process.exit(main());
}
