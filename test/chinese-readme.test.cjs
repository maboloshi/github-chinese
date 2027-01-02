const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'main.user.js'), 'utf8');
const context = vm.createContext({ URL, window: { location: new URL('https://github.com/owner/demo') } });
vm.runInContext(source.slice(source.indexOf('    function findChineseReadme('),
    source.indexOf('    let readmeView =')), context);

function find(links, files = [], ref = 'main') {
    const article = { querySelectorAll: () => links.map(href => ({ getAttribute: () => href })) };
    return context.findChineseReadme(article, 'owner/demo', ref,
        files.map(name => ({ name, contentType: 'file' })));
}

test('优先使用同仓库当前分支中的语言链接，允许子目录', () => {
    const target = '/Owner/Demo/blob/main/readme-translations/README.zh.md';
    assert.equal(find([target + '#intro'], ['README_CN.md']), target);
    assert.equal(find([], ['README.zh.md', 'README.zh-CN.md'], 'release/v1'),
        '/owner/demo/blob/release/v1/README.zh-CN.md');
});

test('不探测外站、其他仓库、其他分支或非简体 README', () => {
    assert.equal(find([
        'https://example.com/owner/demo/blob/main/README.zh.md',
        '/owner/other/blob/main/README.zh.md',
        '/owner/demo/blob/main2/README.zh.md',
        '/owner/demo/blob/main/README.zh-TW.md',
        '/owner/demo/blob/main/README.zh-Hant.md',
        '/owner/demo/blob/main/NOTREADME.zh.md',
        '/owner/demo/blob/main/%ff/README.zh.md',
    ], ['README.md', 'README.ja.md']), null);
});

test('默认自述已经是简体或繁体中文时保留原文', () => {
    for (const textContent of ['这是简体中文说明', '這是繁體中文說明', 'English README']) {
        const article = { cloneNode: () => ({ textContent, querySelectorAll: () => [] }) };
        assert.equal(context.isChineseReadme(article), !textContent.startsWith('English'));
    }
});

// 将 CHROMIUM 指向独立的 Chromium 可执行文件，使用临时配置离线回放。
test('首次加载失败可重试，过期响应不影响当前自述', { skip: !process.env.CHROMIUM }, t => {
    const { execFileSync } = require('node:child_process');
    const { pathToFileURL } = require('node:url');
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'readme-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
    const file = path.join(dir, 'test.html');
    const start = source.indexOf('    function findChineseReadme(');
    const end = source.indexOf('\n    }', source.indexOf('function mountChineseReadme(', start)) + 6;
    const cache = source.indexOf("document.addEventListener('turbo:before-cache'");
    fs.writeFileSync(file, `<!doctype html><meta charset="utf-8">
        <react-app app-name="code-view">
            <script type="application/json" data-target="react-app.embeddedData">
                {"payload":{"codeViewRepoRoute":{"path":"/","refInfo":{"name":"main"}}}}
            </script>
            <article class="markdown-body" itemprop="text">README<a href="/owner/demo/blob/main/README.zh.md">中文</a></article>
        </react-app>
        <script>
        (async function (window) {
            const State = { featureSet: { enable_chineseReadme: true }, pageConfig: { currentPageType: 'repository' } };
            const readRepositoryNwo = () => 'owner/demo';
            const writes = [];
            const GM_getValue = (_, fallback) => fallback;
            const GM_setValue = (key, value) => writes.push(value);
            const requests = [];
            const fetch = () => new Promise(resolve => requests.push(resolve));
            ${source.slice(start, end)}
            ${source.slice(cache, source.indexOf('});', cache) + 3)}
            const check = (ok, message) => { if (!ok) throw Error(message); };
            const original = document.querySelector('article');
            const button = () => document.querySelector('button');
            const reply = async (resolve, status) => {
                resolve({ ok: status === 200, text: () => '<react-app app-name="code-view"><article class="markdown-body" itemprop="text">译文</article></react-app>' });
                await Promise.resolve();
            };
            mountChineseReadme();
            check(!button() && requests.length === 1, '首次加载不显示空按钮');
            await reply(requests.shift(), 503);
            const retry = button();
            check(retry?.textContent === '重试加载简体中文' && retry.offsetWidth && !retry.disabled, '首次失败缺少可用的重试按钮');
            retry.click();
            retry.click();
            check(requests.length === 1 && retry.disabled, '加载期间禁止重复请求');
            await reply(requests.shift(), 503);
            check(original.isConnected && !writes.length && button() === retry &&
                document.querySelectorAll('button').length === 1, '重复失败保留原文、偏好和唯一按钮');
            retry.click();
            await reply(requests.shift(), 200);
            check(retry.textContent === '查看原文' && retry.nextElementSibling.textContent === '译文', '重试成功');
            retry.click();
            check(original.isConnected && writes.join() === 'true,false', '切回原文并记住选择');
            restoreReadme();
            mountChineseReadme();
            const stale = requests.shift();
            document.dispatchEvent(new Event('turbo:before-cache'));
            mountChineseReadme();
            check(!button() && !requests.length, '快照前不重新挂载');
            State.cachingReadme = false;
            mountChineseReadme();
            await reply(stale, 503);
            check(!button(), '同路径重新挂载后忽略旧失败');
            window.location.pathname = '/owner/other';
            await reply(requests.shift(), 503);
            check(!button() && original.isConnected, '路径改变后忽略旧失败');
            mountChineseReadme();
            window.location.pathname = '/owner/demo';
            mountChineseReadme();
            const lateSuccess = requests.shift();
            original.replaceWith(original.cloneNode(true));
            mountChineseReadme();
            await reply(lateSuccess, 200);
            check(!button() && document.querySelector('article').textContent === 'README中文', '替换正文后忽略旧成功');
        })({ location: new URL('https://github.com/owner/demo') })
            .then(() => document.body.textContent = '通过', error => document.body.textContent = error.message);
        </script>`);
    const dom = execFileSync(process.env.CHROMIUM, [
        '--headless', '--disable-background-networking', '--user-data-dir=' + path.join(dir, 'profile'),
        '--dump-dom', pathToFileURL(file).href,
    ], { encoding: 'utf8', timeout: 20000, windowsHide: true });
    assert.match(dom, /<body>通过<\/body>/);
});
