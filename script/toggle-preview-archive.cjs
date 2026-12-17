#!/usr/bin/env node
'use strict';

/**
 * 一键开关存档预览（PREVIEW_ARCHIVE），省得手工改脚本。
 *
 * 用法：node script/toggle-preview-archive.cjs on|off|status [--dir <目录>]
 *
 * 用 acorn 定位布尔字面量的位置，只替换 true/false 这几个字符，缩进、注释、
 * 行尾都不动。默认处理仓库根目录下的 *.user.js，没有开关的文件直接跳过。
 */

const fs = require('node:fs');
const path = require('node:path');

let acorn;

try {
    acorn = require('acorn');
} catch {
    console.error('✖ 缺少 acorn，请先在仓库根目录执行 npm install');
    process.exit(1);
}

const OPTIONS = 'PREVIEW_ARCHIVE';

/**
 * 取标识符名或字符串字面量的值。
 *
 * @param {object} node AST 节点
 * @returns {string|null} 名称
 */
function staticName(node) {
    if (!node) return null;
    if (node.type === 'Identifier') return node.name;
    if (node.type === 'Literal' && typeof node.value === 'string') return node.value;

    return null;
}

/**
 * 找出开关的布尔字面量节点。
 *
 * @param {object} ast Program 节点
 * @returns {object|null} 布尔字面量节点
 */
function findSwitchLiteral(ast) {
    const stack = [ast];

    while (stack.length > 0) {
        const node = stack.pop();

        if (!node || typeof node.type !== 'string') continue;

        if (node.type === 'Property' && !node.computed && staticName(node.key) === OPTIONS
            && node.value?.type === 'Literal' && typeof node.value.value === 'boolean') {
            return node.value;
        }

        if (node.type === 'VariableDeclarator' && staticName(node.id) === OPTIONS
            && node.init?.type === 'Literal' && typeof node.init.value === 'boolean') {
            return node.init;
        }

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

    return null;
}

/**
 * 把源码里的开关改成目标值，只替换布尔字面量本身。
 *
 * @param {string} source 源码
 * @param {object} literal 布尔字面量节点
 * @param {boolean} wanted 目标值
 * @returns {string} 替换后的源码
 */
function rewrite(source, literal, wanted) {
    return source.slice(0, literal.start) + String(wanted) + source.slice(literal.end);
}

/**
 * 解析命令行参数。
 *
 * @param {string[]} argv 去掉 node 与脚本名后的参数
 * @param {string} [defaultDir] 未指定 --dir 时的目录
 * @returns {{command: string|null, dir: string}} 命令与目录
 */
function parseArgs(argv, defaultDir = path.join(__dirname, '..')) {
    const dirIndex = argv.indexOf('--dir');

    return { command: argv.find((arg, i) => !arg.startsWith('--') && (dirIndex === -1 || i !== dirIndex + 1)) || null, dir: dirIndex === -1 ? defaultDir : path.resolve(argv[dirIndex + 1] || '.') };
}

/**
 * 执行命令。
 *
 * @param {string|null} command on / off / status
 * @param {string} dir 脚本目录
 * @returns {number} 退出码
 */
function main(command, dir) {
    if (!['on', 'off', 'status'].includes(command)) {
        console.error(`用法：node script/toggle-preview-archive.cjs on|off|status [--dir <目录>]

  on      把 PREVIEW_ARCHIVE 改成 true（本地预览存档页译文）
  off     改回 false（提交前的发行状态）
  status  列出各脚本当前的值`);
        return 2;
    }

    const wanted = command === 'on';
    let failed = false;
    let touched = 0;

    for (const file of fs.readdirSync(dir, { withFileTypes: true })
        .filter(entry => entry.isFile() && entry.name.endsWith('.user.js'))
        .map(entry => path.join(dir, entry.name))
        .sort()) {
        const name = path.relative(dir, file);
        const source = fs.readFileSync(file, 'utf8');
        let literal;

        try {
            literal = findSwitchLiteral(acorn.parse(source, {
                ecmaVersion: 'latest',
                sourceType: 'script',
                allowAwaitOutsideFunction: true,
                allowReturnOutsideFunction: true,
                allowImportExportEverywhere: true,
                allowHashBang: true,
            }));
        } catch (error) {
            console.error(`⚠ ${name} 无法解析（${error.message}），未改动`);
            failed = true;
            continue;
        }

        if (!literal) continue;

        const current = literal.value;

        if (command === 'status') {
            console.log(`${name}: ${current}`);
            continue;
        }

        if (current === wanted) {
            console.log(`${name}: 已是 ${wanted}，无需修改`);
            continue;
        }

        fs.writeFileSync(file, rewrite(source, literal, wanted));
        console.log(`${name}: ${current} → ${wanted}`);
        touched++;
    }

    if (command !== 'status' && touched === 0 && !failed) {
        console.log('没有需要修改的文件');
    }

    return failed ? 1 : 0;
}

module.exports = { parseArgs, findSwitchLiteral, rewrite };

if (require.main === module) {
    const { command, dir } = parseArgs(process.argv.slice(2));

    process.exit(main(command, dir));
}
