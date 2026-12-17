const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const { loadI18N } = require('./helpers/load-config.cjs');
const { loadArchiveFixture } = require('./helpers/archive-fixture.cjs');
const { loadFunction, loadSource, objectLiteralAt, sliceBlock } = require('./helpers/user-script.cjs');

// 存档列表不进版本库（见 .gitignore）：测试时读本地缓存，没有就用 CDX 接口现抓。
// 抓不到（离线、接口 429/503）时相关用例整组跳过，不去赌网络。
let archiveFixture = null;
let archiveUnavailable = '';
try {
    archiveFixture = loadArchiveFixture();
} catch (error) {
    archiveUnavailable = error.message;
}

/**
 * 注册依赖存档列表的用例；列表不可用时只留一条带原因的跳过记录。
 *
 * @param {string} name 用例名
 * @param {() => void} fn 用例体
 */
const archiveTest = (name, fn) => (archiveUnavailable
    ? test(name, { skip: archiveUnavailable }, () => { })
    : test(name, fn));

/**
 * 拼出快照的播放地址。
 *
 * @param {{timestamp: string, original: string}} record 夹具里的快照记录
 * @returns {string} 形如 /web/<时间戳>/<原始地址> 的地址
 */
const playbackUrl = ({ timestamp, original }) => `https://web.archive.org/web/${timestamp}/${original}`;

const archivedCliUrls = archiveFixture ? archiveFixture.cli.map(playbackUrl) : [];

archiveTest('存档列表包含 CLI 首页快照', () => {
    // CDX 的 collapse=urlkey 给的是每个地址最早的抓取；首页必须在册，
    // 否则说明抓取时漏掉了接口返回的第一条记录。
    assert.ok(
        archiveFixture.cli.some(record => record.original === 'https://cli.github.com/'),
        '列表应包含 https://cli.github.com/ 的快照',
    );
});

/**
 * 取出脚本里的站点映射：主脚本在 CONFIG.PAGE_MAP，greasyfork 变体是局部的
 * siteMapping。
 *
 * @param {string} fileName 仓库根目录下的脚本文件名
 * @returns {Record<string, string>} 站点域名 → 类型
 */
function loadSiteMap(fileName) {
    const source = loadSource(fileName);

    return source.includes('const siteMapping = {')
        ? vm.runInNewContext(`(${objectLiteralAt(source, 'const siteMapping = {')})`)
        : vm.runInNewContext(`(${objectLiteralAt(source, 'const CONFIG = {')})`).PAGE_MAP;
}

/**
 * 取出站点解析函数。resolveSite 用 WHATWG URL 取主机名，裸上下文里没有这个全局。
 *
 * @param {string} fileName 仓库根目录下的脚本文件名
 * @returns {(href: string, siteMap: Record<string, string>, previewArchive: boolean) => string} 解析函数
 */
function loadResolveSite(fileName) {
    return loadFunction(fileName, 'function resolveSite(', { URL });
}

/**
 * 逐条比对「地址 → 站点类型」表。
 *
 * @param {(href: string, siteMap: Record<string, string>, previewArchive: boolean) => string} resolveSite 脚本里的站点解析函数
 * @param {Record<string, string>} siteMap 站点域名 → 类型
 * @param {Record<string, string>} expected 地址 → 期望的站点类型
 * @param {boolean} previewArchive 是否打开存档预览开关
 */
function assertSiteTypes(resolveSite, siteMap, expected, previewArchive) {
    for (const [href, site] of Object.entries(expected)) {
        assert.equal(resolveSite(href, siteMap, previewArchive), site, `${href} 应识别为 ${site} 站点`);
    }
}

/**
 * 用最小的 DOM / URL 桩跑真实的页面类型判断，等价于在给定地址上打开脚本。
 * 返回的函数可反复调用：复用同一个 vm 上下文，只替换 location 桩。
 * 返回 'cli' 才说明脚本会把 cli 词库套到这一页。
 *
 * @param {string} fileName 仓库根目录下的脚本文件名
 * @param {string} localeFile 该脚本对应的词库文件名
 * @param {{previewArchive?: boolean}} [options] previewArchive 覆盖存档预览开关
 * @returns {(href: string) => string|false} 页面类型，false 表示脚本不会翻译该页
 */
function createPageTypeDetector(fileName, localeFile, { previewArchive = true } = {}) {
    const source = loadSource(fileName);
    const locationStub = { href: '', hostname: '', pathname: '', search: '' };
    const context = vm.createContext({
        I18N: loadI18N(localeFile),
        document: {
            body: { className: '', classList: { contains: () => false } },
            head: { querySelector: () => null },
            getElementsByName: () => [],
        },
        location: locationStub,
        window: { location: locationStub },
        console: { log: () => { }, warn: () => { } },
        lang: 'zh-CN',
        URL, // vm 上下文没有 WHATWG 全局，必须显式注入
    });

    if (source.includes('function getPage(')) {
        vm.runInContext(`const PREVIEW_ARCHIVE = ${previewArchive};`, context);
    } else {
        vm.runInContext(`const CONFIG = ${objectLiteralAt(source, 'const CONFIG = {')};`, context);
        vm.runInContext(`CONFIG.PREVIEW_ARCHIVE = ${previewArchive};`, context);
    }

    // 页面类型判断改用 resolveSite 后，要把它一并载入；脚本还没实现时就不注入，
    // 让用例去断言行为，而不是在搭桩阶段报「函数不存在」
    if (source.includes('function resolveSite(')) {
        vm.runInContext(sliceBlock(source, 'function resolveSite('), context);
    }

    // 仓库路径回退依赖页面元数据与路由表；这里只验站点解析，用空实现占位
    if (source.includes('function readRepositoryNwo(')) {
        vm.runInContext(`function readRepositoryNwo() { return ''; }`, context);
    }
    if (source.includes('function isFallbackRepositoryPath(')) {
        vm.runInContext(`function isFallbackRepositoryPath() { return false; }`, context);
    }
    if (source.includes('function getOwnerFromPath(')) {
        vm.runInContext(`function getOwnerFromPath() { return null; }`, context);
    }

    return href => {
        const url = new URL(href);
        Object.assign(locationStub, {
            href,
            hostname: url.hostname,
            pathname: url.pathname,
            search: url.search,
        });
        return vm.runInContext(`(function () { return (${source.includes('function getPage(')
            ? sliceBlock(source, 'function getPage(')
            : sliceBlock(source, 'function detectPageType(')})(); })`, context)();
    };
}

// 四个脚本变体都要能识别存档页，避免只改一处。localeFile 是脚本对应的词库，
// 用来跑真实的页面类型判断。
for (const [fileName, localeFile] of [
    ['main.user.js', 'locals.js'],
    ['main_zh-TW.user.js', 'locals_zh-TW.js'],
    ['main(nju.edu).user.js', 'locals.js'],
    ['main(greasyfork).user.js', 'locals(greasyfork).js'],
]) {
    test(`${fileName} 的站点映射覆盖 CLI`, () => {
        assert.equal(loadSiteMap(fileName)['cli.github.com'], 'cli');
    });

    test(`${fileName} 直接访问时站点类型不变`, () => {
        assertSiteTypes(loadResolveSite(fileName), loadSiteMap(fileName), {
            'https://cli.github.com/': 'cli',
            'https://gist.github.com/octocat/1': 'gist',
            'https://www.githubstatus.com/': 'status',
            'https://github.com/cli/cli': 'github',
            'https://example.com/': 'github',
        }, true);
    });

    archiveTest(`${fileName} Web Archive 的每条 CLI 存档都解析出原始站点`, () => {
        assert.ok(archivedCliUrls.length > 0, '存档列表应至少包含一条 CLI 快照');
        for (const href of archivedCliUrls) {
            assert.equal(loadResolveSite(fileName)(href, loadSiteMap(fileName), true), 'cli', `${href} 应识别为 cli 站点`);
        }
    });

    archiveTest(`${fileName} 存档地址的修饰符与短时间戳同样识别`, () => {
        // if_/id_/im_/cs_ 与短时间戳是播放地址的可选部件，用接口返回的第一条
        // 快照派生，避免另外手写地址。
        const { timestamp, original } = archiveFixture.cli[0];

        assertSiteTypes(loadResolveSite(fileName), loadSiteMap(fileName), {
            [`https://web.archive.org/web/${timestamp}if_/${original}`]: 'cli',
            [`https://web.archive.org/web/${timestamp}id_/${original}`]: 'cli',
            [`https://web.archive.org/web/${timestamp}im_/${original}`]: 'cli',
            [`https://web.archive.org/web/${timestamp}cs_/${original}`]: 'cli',
            [`https://web.archive.org/web/${timestamp.slice(0, 4)}/${original}`]: 'cli',
            [`http://web.archive.org/web/${timestamp}/${original}`]: 'cli',
        }, true);
    });

    archiveTest(`${fileName} 非 CLI 站点的存档按原始站点还原`, () => {
        const resolveSite = loadResolveSite(fileName);
        const siteMap = loadSiteMap(fileName);

        for (const record of archiveFixture.otherSites) {
            assert.equal(resolveSite(playbackUrl(record), siteMap, true), record.site, `${record.original} 不应被判成 cli`);
        }

        // 把真实快照的原始主机换掉后，同样不应落到 cli
        const { timestamp, original } = archiveFixture.cli[0];
        assert.equal(
            resolveSite(`https://web.archive.org/web/${timestamp}/${original.replace('cli.github.com', 'example.com')}`, siteMap, true),
            'github',
        );
    });

    test(`${fileName} 非快照的存档页不误判`, () => {
        // 这几条是合成的负例——存档站的框架页本身不是任何站点的快照，
        // 不从 CDX 抓取。
        for (const href of [
            'https://web.archive.org/',
            'https://web.archive.org/web/',
            'https://web.archive.org/web/20240101000000/',
            // 通配搜索页不是快照
            'https://web.archive.org/web/20240101000000*/cli.github.com/*',
        ]) {
            assert.equal(loadResolveSite(fileName)(href, loadSiteMap(fileName), true), 'github', `${href} 不应被当成快照`);
        }
    });

    test(`${fileName} 存档预览开关默认关闭`, () => {
        // 存档页的译文覆盖还不完整，默认不接管；开发者把它改成 true 才能看到
        // 存档页的翻译效果。主脚本在 CONFIG.PREVIEW_ARCHIVE，greasyfork 变体是脚本级常量。
        // 这条只读源码、不碰存档列表，必须始终运行——否则断网时误改的开关会一路放行。
        const source = loadSource(fileName);
        let previewArchive;
        if (source.includes('const siteMapping = {')) {
            const match = source.match(/const PREVIEW_ARCHIVE = (true|false)/);
            assert.notEqual(match, null, '脚本应提供 PREVIEW_ARCHIVE 开关');
            previewArchive = match[1] === 'true';
        } else {
            previewArchive = vm.runInNewContext(`(${objectLiteralAt(source, 'const CONFIG = {')})`).PREVIEW_ARCHIVE;
        }
        assert.equal(previewArchive, false, 'PREVIEW_ARCHIVE 应默认关闭，不面向最终用户');
    });

    archiveTest(`${fileName} 开关关闭时不接管存档页`, () => {
        const [record] = archiveFixture.cli;
        const href = playbackUrl(record);

        assert.equal(loadResolveSite(fileName)(href, loadSiteMap(fileName), false), 'github', '开关关闭时不应接管存档页');
        assert.notEqual(
            createPageTypeDetector(fileName, localeFile, { previewArchive: false })(href),
            'cli',
            '开关关闭时存档页不应套用 cli 词库',
        );
    });

    test(`${fileName} 页面类型判断改走站点解析`, () => {
        assert.match(
            loadSource(fileName),
            /resolveSite\(\s*(?:window\.)?location\.href/,
            'detectPageType 应把页面地址交给 resolveSite，存档页才能落到 cli 类型',
        );
    });

    test(`${fileName} 直接访问 cli.github.com 时套用 cli 词库`, () => {
        assert.equal(createPageTypeDetector(fileName, localeFile)('https://cli.github.com/'), 'cli');
    });

    archiveTest(`${fileName} 存档页同样套用 cli 词库`, () => {
        for (const href of archivedCliUrls) {
            // 跑真实的页面类型判断：只有返回 cli，存档页才会用上 cli 词库、
            // 标点回填与 .cli-window 忽略规则。
            assert.equal(createPageTypeDetector(fileName, localeFile)(href), 'cli', `${href} 应套用 cli 词库`);
        }
    });
}
