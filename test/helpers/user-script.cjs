'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');

/**
 * 读取仓库根目录下的用户脚本源码。
 *
 * @param {string} fileName 脚本文件名
 * @returns {string} 脚本源码
 */
function loadSource(fileName) {
    return fs.readFileSync(path.join(ROOT, fileName), 'utf8');
}

/**
 * 从 marker 处起，截取到配对的大括号为止（含 marker 本身）。
 *
 * @param {string} source 脚本源码
 * @param {string} marker 起始标记
 * @returns {string} 截取到的片段
 */
function sliceBlock(source, marker) {
    const start = source.indexOf(marker);
    assert.notEqual(start, -1, `脚本应提供 ${marker.trim()}`);

    let depth = 0;
    for (let index = source.indexOf('{', start); index < source.length; index++) {
        if (source[index] === '{') depth++;
        else if (source[index] === '}') {
            depth--;
            if (depth === 0) return source.slice(start, index + 1);
        }
    }

    assert.fail(`${marker.trim()} 的大括号未闭合`);
}

/**
 * 取出 marker 处对象字面量本身（去掉 marker 前缀）。
 *
 * @param {string} source 脚本源码
 * @param {string} marker 起始标记
 * @returns {string} 对象字面量
 */
function objectLiteralAt(source, marker) {
    const block = sliceBlock(source, marker);

    return block.slice(block.indexOf('{'));
}

/**
 * 取出脚本里的一个函数，在隔离上下文中求值后返回，用例验证的是运行时的那份实现。
 *
 * @param {string} fileName 脚本文件名
 * @param {string} marker 函数签名前缀，如 'function resolveSite('
 * @param {object} [globals] 函数依赖的全局变量
 * @returns {Function} 取出的函数
 */
function loadFunction(fileName, marker, globals = {}) {
    const code = `(${sliceBlock(loadSource(fileName), marker)})`;

    return vm.runInNewContext(code, globals, { filename: path.join(ROOT, fileName) });
}

module.exports = { loadSource, sliceBlock, objectLiteralAt, loadFunction };
