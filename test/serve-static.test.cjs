'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { createServer } = require('../script/serve-static.cjs');

/**
 * 以随机端口启动静态服务，跑完即关闭。
 * @param {(baseUrl: string) => Promise<void>} run 测试体
 * @returns {Promise<void>}
 */
async function withServer(run) {
    const server = createServer();
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    try {
        await run(`http://127.0.0.1:${port}`);
    } finally {
        await new Promise(resolve => server.close(resolve));
    }
}

/**
 * 发出原始请求，避开 fetch 对路径中 `..` 的规范化。
 * @param {string} baseUrl 服务地址
 * @param {string} requestPath 未经规范化的请求路径
 * @returns {Promise<{status: number, body: string}>} 状态码与响应体
 */
function rawGet(baseUrl, requestPath) {
    const { hostname, port } = new URL(baseUrl);

    return new Promise((resolve, reject) => {
        http.get({ hostname, port, path: requestPath }, res => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', chunk => (body += chunk));
            res.on('end', () => resolve({ status: res.statusCode, body }));
        }).on('error', reject);
    });
}

test('serve-static 按仓库根目录返回脚本', async () => {
    await withServer(async baseUrl => {
        const res = await fetch(`${baseUrl}/locals.js`);

        assert.equal(res.status, 200);
        assert.match(res.headers.get('content-type'), /javascript/);
        assert.match(await res.text(), /locals\.js/);
    });
});

test('serve-static 对缺失文件返回 404', async () => {
    await withServer(async baseUrl => {
        assert.equal((await fetch(`${baseUrl}/no-such-file.js`)).status, 404);
    });
});

test('serve-static 拒绝跳出仓库根目录的路径', async () => {
    await withServer(async baseUrl => {
        assert.equal((await rawGet(baseUrl, '/..%2f..%2fpackage.json')).status, 403);
    });
});
