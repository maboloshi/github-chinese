#!/usr/bin/env node
'use strict';

/**
 * 重新生成 test/fixtures/cli-archive-urls.json。
 *
 * 存档地址一律取自 Web Archive 的 CDX 搜索接口，不手写；生成的列表不进版本库
 * （见 .gitignore），测试时按需调用本脚本。接口的 https 端点常回 503，故用 http。
 *
 * 用法：node script/update-cli-archive-urls.cjs [输出文件] [--proxy http://host:port]
 *       [--attempts 3] [--timeout 20000]
 */

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const FIXTURE_FILE = path.join(__dirname, '..', 'test', 'fixtures', 'cli-archive-urls.json');
const ENDPOINT = 'http://web.archive.org/cdx/search/cdx';

// collapse=urlkey 让接口对每个地址只回一条（最早的那次抓取），结果按 urlkey 排序。
// CLI 只抓首页：手册页本轮不翻译，别把无关页面锁进夹具。
const QUERIES = [
    { group: 'cli', url: 'cli.github.com/', matchType: 'exact', limit: 500 },
    { group: 'otherSites', url: 'gist.github.com/', limit: 20, site: 'gist' },
];

/**
 * 拼出 CDX 搜索地址，与夹具 generatedBy 记录的形式一致。
 *
 * @param {{url: string, matchType?: string, limit: number}} query 查询条件
 * @param {string} endpoint 接口地址
 * @returns {string} 搜索地址
 */
function cdxUrl({ url, matchType = 'prefix', limit }, endpoint = ENDPOINT) {
    return `${endpoint}?url=${url}&matchType=${matchType}&output=json&fl=timestamp,original`
        + '&filter=mimetype:text/html&filter=statuscode:200&collapse=urlkey'
        + `&limit=${limit}`;
}

/**
 * 把 CDX 的 JSON 输出解析成抓取记录。
 *
 * @param {string} text 接口返回的 JSON 文本
 * @returns {{timestamp: string, original: string}[]} 时间戳 + 原始地址
 */
function parseCdx(text) {
    return JSON.parse(text)
        .filter(row => Array.isArray(row) && /^\d{4,14}$/.test(row[0])) // 首行是字段名
        .map(([timestamp, original]) => ({ timestamp, original }))
        .filter(({ original }) => !/[?#]/.test(original)); // ?fbclid= 这类抓取不是页面本身
}

/**
 * 按分组去重并整理成夹具结构，同一地址保留最早的抓取。
 * 顺序沿用接口的 urlkey 排序，重新生成时的差异只来自新增或消失的抓取。
 *
 * @param {Record<string, {timestamp: string, original: string, site?: string}[]>} groups 分组 → 抓取记录
 * @param {string} fetchedAt 抓取日期（YYYY-MM-DD）
 * @returns {object} 夹具对象
 */
function buildFixture(groups, fetchedAt) {
    const byEarliest = records => {
        const earliest = new Map();
        for (const record of records) {
            const kept = earliest.get(record.original);
            if (!kept || record.timestamp < kept.timestamp) earliest.set(record.original, record);
        }
        return [...earliest.values()]
            .sort((a, b) => (a.original < b.original ? -1 : a.original > b.original ? 1 : 0));
    };

    return {
        generatedBy: QUERIES.map(query => cdxUrl(query)),
        fetchedAt,
        method: 'CDX search API with collapse=urlkey, which returns the earliest capture per URL; '
        + 'text/html with status 200 only; captures whose original carries a query string or hash are dropped',
        cli: byEarliest(groups.cli).map(({ timestamp, original }) => ({ timestamp, original })),
        otherSites: byEarliest(groups.otherSites)
            .map(({ timestamp, original, site }) => ({ site, timestamp, original })),
    };
}

/**
 * 发起一次 GET 请求；给了代理就把绝对 URI 作为请求路径交给代理。
 *
 * @param {string} url 目标地址
 * @param {{proxy?: string, timeout?: number}} [options] 代理与超时
 * @returns {Promise<string>} 响应正文
 */
function getText(url, { proxy, timeout = 60000 } = {}) {
    const target = new URL(url);
    const viaProxy = proxy ? new URL(proxy) : null;

    return new Promise((resolve, reject) => {
        const request = http.get({
            host: viaProxy ? viaProxy.hostname : target.hostname,
            port: Number(viaProxy ? viaProxy.port : target.port) || 80,
            path: viaProxy ? url : `${target.pathname}${target.search}`,
            headers: { Host: target.host },
            timeout,
        }, response => {
            let body = '';
            response.setEncoding('utf8');
            response.on('data', chunk => { body += chunk; });
            response.on('end', () => {
                if (response.statusCode === 200) {
                    resolve(body);
                    return;
                }

                const error = new Error(`HTTP ${response.statusCode}`);
                error.status = response.statusCode;
                reject(error);
            });
        });

        request.on('timeout', () => {
            const error = new Error(`请求超时 ${timeout / 1000}s`);
            error.code = 'ETIMEDOUT';
            request.destroy(error);
        });
        request.on('error', reject);
    });
}

/**
 * 抓取全部查询并重写夹具。
 *
 * @param {object} [options] 覆盖项
 * @param {string} [options.endpoint] 接口地址，默认 Web Archive
 * @param {string} [options.target] 输出文件，默认仓库里的夹具
 * @param {string} [options.proxy] HTTP 代理
 * @param {number} [options.attempts] 单个查询的最多尝试次数，默认 3
 * @param {number} [options.timeout] 单次请求超时（毫秒），默认 20000
 * @returns {Promise<{cli: number, otherSites: number}>} 写入的条数
 */
async function updateFixture({
    endpoint = ENDPOINT,
    target = FIXTURE_FILE,
    proxy = process.env.HTTP_PROXY || process.env.http_proxy,
    attempts = 3,
    timeout = 20000,
} = {}) {
    const groups = { cli: [], otherSites: [] };

    for (const query of QUERIES) {
        let body;
        // 接口会间歇性回 429/502/503，这类响应与超时退避重试；
        // 断网、域名解析失败等重试也没用的错误直接抛出
        for (let attempt = 1; ; attempt++) {
            try {
                body = await getText(cdxUrl(query, endpoint), { proxy, timeout });
                break;
            } catch (error) {
                if (!(error.status === 429 || error.status >= 500 || error.code === 'ETIMEDOUT') || attempt >= attempts) throw error;

                const wait = attempt * 5000;
                console.warn(`[archive] ${error.message}，${wait / 1000}s 后重试（${attempt}/${attempts}）`);
                await new Promise(resolve => setTimeout(resolve, wait));
            }
        }

        const records = parseCdx(body);
        console.log(`[archive] ${query.url} → ${records.length} 条`);
        groups[query.group].push(...records.map(record => ({ ...record, site: query.site })));
    }

    const fixture = buildFixture(groups, new Date().toISOString().slice(0, 10));
    fs.mkdirSync(path.dirname(target), { recursive: true }); // 目录不在版本库里，新克隆时先建
    fs.writeFileSync(target, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');
    console.log(`[archive] 已写入 ${path.relative(process.cwd(), target)}：`
        + `cli ${fixture.cli.length} 条，其他站点 ${fixture.otherSites.length} 条`);

    return { cli: fixture.cli.length, otherSites: fixture.otherSites.length };
}

if (require.main === module) {
    const args = process.argv.slice(2);
    const option = name => {
        const index = args.indexOf(name);
        return index === -1 ? undefined : args[index + 1];
    };
    const proxy = option('--proxy');

    updateFixture({
        target: args.find(arg => !arg.startsWith('--') && arg !== proxy) || FIXTURE_FILE,
        proxy,
        attempts: Number(option('--attempts')) || undefined,
        timeout: Number(option('--timeout')) || undefined,
    }).catch(error => {
        console.error('[archive] 抓取失败：', error.message);
        process.exitCode = 1;
    });
}

module.exports = { buildFixture, cdxUrl, getText, parseCdx, updateFixture };
