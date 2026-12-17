'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const FIXTURE_FILE = path.join(__dirname, '..', 'fixtures', 'cli-archive-urls.json');
const GENERATOR = path.join(__dirname, '..', '..', 'script', 'update-cli-archive-urls.cjs');

/**
 * 读取 Web Archive 存档列表。列表不进版本库，缺失时先用 CDX 接口生成；
 * 生成失败（离线、接口 429/503 持续）时抛错，调用方据此跳过相关用例。
 *
 * @returns {object} 存档列表
 */
function loadArchiveFixture() {
    if (!fs.existsSync(FIXTURE_FILE)) {
        try {
            // 测试不该等网络：一次请求、8 秒封顶，抓不到就交给调用方跳过
            execFileSync(process.execPath, [GENERATOR, '--attempts', '1', '--timeout', '8000'], {
                encoding: 'utf8',
                stdio: 'pipe',
            });
        } catch (error) {
            throw new Error(`未能从 CDX 接口生成存档列表（${(String(error.stderr || error.message).trim().split('\n')).filter(line => line.trim()).pop() || '未知原因'}）`);
        }
    }

    try {
        return JSON.parse(fs.readFileSync(FIXTURE_FILE, 'utf8'));
    } catch (error) {
        throw new Error(`本地存档列表无法解析，删掉 ${FIXTURE_FILE} 可重新生成（${error.message}）`);
    }
}

module.exports = { FIXTURE_FILE, loadArchiveFixture };
