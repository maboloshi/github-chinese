#!/usr/bin/env node
'use strict';

/**
 * 静态文件服务：把仓库根目录挂到本地端口，供 VS Code 扩展联调时拉取词库与主脚本。
 *
 * 只要 NodeJS，不引入额外依赖，也不假设机器上有 Python。
 *
 * 用法：node script/serve-static.cjs [端口]（默认 18765）
 */

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

/**
 * 把请求路径解析成仓库内的绝对路径，越出根目录时返回 null。
 *
 * @param {string} requestUrl 请求地址（可含查询串）
 * @returns {string|null} 文件绝对路径
 */
function resolveRequestPath(requestUrl) {
    let pathname = requestUrl.split('?')[0];

    try {
        pathname = decodeURIComponent(pathname);
    } catch {
        return null;
    }

    const target = path.resolve(ROOT, `.${pathname === '/' ? '/index.html' : pathname}`);

    return target === ROOT || target.startsWith(ROOT + path.sep) ? target : null;
}

/**
 * 创建静态服务（不监听），测试可自行选择随机端口。
 *
 * @returns {import('node:http').Server} HTTP 服务
 */
function createServer() {
    return http.createServer((req, res) => {
        const target = resolveRequestPath(req.url || '/');

        if (!target) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Forbidden');
            return;
        }

        fs.readFile(target, (err, data) => {
            if (err) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('Not Found');
                return;
            }

            res.writeHead(200, { 'Content-Type': {
                '.js': 'application/javascript; charset=utf-8',
                '.json': 'application/json; charset=utf-8',
                '.md': 'text/markdown; charset=utf-8',
            }[path.extname(target)] || 'application/octet-stream' });
            res.end(data);
        });
    });
}

module.exports = { createServer, resolveRequestPath, ROOT };

if (require.main === module) {
    const port = Number(process.argv[2]) || 18765;

    createServer().listen(port, '127.0.0.1', () => {
        console.log(`静态服务已启动：http://127.0.0.1:${port}/（根目录 ${ROOT}）`);
    });
}
