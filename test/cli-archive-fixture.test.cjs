const assert = require('node:assert/strict');
const test = require('node:test');

const { loadArchiveFixture } = require('./helpers/archive-fixture.cjs');
const { buildFixture, cdxUrl, parseCdx } = require('../script/update-cli-archive-urls.cjs');

// 存档列表不进版本库：只在本地缓存缺失时才联网生成，抓不到就跳过。
let archiveFixture = null;
let archiveUnavailable = '';
try {
    archiveFixture = loadArchiveFixture();
} catch (error) {
    archiveUnavailable = error.message;
}

/**
 * 注册依赖存档列表的用例，列表不可用时留一条带原因的跳过记录。
 *
 * @param {string} name 用例名
 * @param {() => void} fn 用例体
 */
const archiveTest = (name, fn) => (archiveUnavailable
    ? test(name, { skip: archiveUnavailable }, () => { })
    : test(name, fn));

test('CDX 输出解析后丢掉表头与带查询串、锚点的抓取', () => {
    // 合成的接口响应，只为覆盖过滤规则，不对应真实抓取
    const payload = JSON.stringify([
        ['timestamp', 'original'],
        ['20240101000000', 'https://cli.github.com/'],
        ['20240202000000', 'https://cli.github.com/?fbclid=1'],
        ['20240303000000', 'https://cli.github.com/#install'],
    ]);

    assert.deepEqual(parseCdx(payload), [
        { timestamp: '20240101000000', original: 'https://cli.github.com/' },
    ]);
});

test('同一地址只保留最早的抓取，结果按地址排序', () => {
    // CDX 时间戳是定宽数字，字典序即时间序；序号只表达抓取先后，不绑定具体日期
    const capture = (order, original) => ({ timestamp: String(order).padStart(14, '0'), original });
    // 示例地址只验证去重与排序，不对应本轮要翻译的站点
    const alpha = 'https://example.com/alpha';
    const earlyAlpha = capture(1, alpha);
    const earlyBeta = capture(2, 'https://example.com/beta');

    const { cli } = buildFixture({
        cli: [capture(3, alpha), earlyBeta, earlyAlpha],
        otherSites: [],
    }, '2024-01-01');

    assert.deepEqual(cli, [earlyAlpha, earlyBeta]);
});

archiveTest('本地存档列表就是生成器的输出', () => {
    // 逐字段比对：锁住 generatedBy 的查询、method 的措辞与记录顺序，
    // 手改过的缓存会在这里露馅。
    assert.deepEqual(buildFixture({
            cli: archiveFixture.cli,
            otherSites: archiveFixture.otherSites,
        }, archiveFixture.fetchedAt), archiveFixture);
});

test('生成器用 HTTP 端点，避开 https 的 503', () => {
    assert.equal(
        cdxUrl({ url: 'cli.github.com/', matchType: 'exact', limit: 500 }),
        'http://web.archive.org/cdx/search/cdx?url=cli.github.com/&matchType=exact&output=json'
        + '&fl=timestamp,original&filter=mimetype:text/html&filter=statuscode:200'
        + '&collapse=urlkey&limit=500',
    );
});
