const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const extensionRoot = path.join(__dirname, '..');
const { resolveSourceUrls, DEFAULT_LOCALS_URL, DEFAULT_MAIN_URL } = require(
    path.join(extensionRoot, 'out', 'sourceUrls.js'),
);

const noSettings = () => undefined;
const settingsFrom = table => setting => table[setting];

test('没有任何覆盖时使用默认镜像', () => {
    assert.deepEqual(resolveSourceUrls(noSettings, {}), {
        locals: DEFAULT_LOCALS_URL,
        main: DEFAULT_MAIN_URL,
    });
    assert.equal(DEFAULT_LOCALS_URL, 'https://mirror.nju.edu.cn/github-chinese/locals.js');
    assert.equal(DEFAULT_MAIN_URL, 'https://mirror.nju.edu.cn/github-chinese/main.user.js');
});

test('用户设置覆盖默认镜像', () => {
    const urls = resolveSourceUrls(
        settingsFrom({
            localsUrl: 'http://127.0.0.1:18765/locals.js',
            mainUrl: 'http://127.0.0.1:18765/main.user.js',
        }),
        {},
    );

    assert.deepEqual(urls, {
        locals: 'http://127.0.0.1:18765/locals.js',
        main: 'http://127.0.0.1:18765/main.user.js',
    });
});

test('环境变量优先于用户设置', () => {
    const urls = resolveSourceUrls(
        settingsFrom({
            localsUrl: 'https://example.test/settings-locals.js',
            mainUrl: 'https://example.test/settings-main.js',
        }),
        {
            GITHUB_CHINESE_LOCALS_URL: 'http://127.0.0.1:19001/locals.js',
            GITHUB_CHINESE_MAIN_URL: 'http://127.0.0.1:19001/main.user.js',
        },
    );

    assert.equal(urls.locals, 'http://127.0.0.1:19001/locals.js');
    assert.equal(urls.main, 'http://127.0.0.1:19001/main.user.js');
});

test('空白值回退到下一优先级', () => {
    const urls = resolveSourceUrls(
        settingsFrom({
            localsUrl: '   ',
            mainUrl: '',
        }),
        {
            GITHUB_CHINESE_LOCALS_URL: '  ',
        },
    );

    assert.equal(urls.locals, DEFAULT_LOCALS_URL);
    assert.equal(urls.main, DEFAULT_MAIN_URL);
});

test('两个地址可以单独覆盖', () => {
    const urls = resolveSourceUrls(noSettings, {
        GITHUB_CHINESE_MAIN_URL: 'http://127.0.0.1:18765/main.user.js',
    });

    assert.equal(urls.locals, DEFAULT_LOCALS_URL);
    assert.equal(urls.main, 'http://127.0.0.1:18765/main.user.js');
});

test('源码不再硬编码回环地址，清单默认值与常量一致', () => {
    const source = fs.readFileSync(path.join(extensionRoot, 'src', 'extension.ts'), 'utf8');
    const manifest = JSON.parse(fs.readFileSync(path.join(extensionRoot, 'package.json'), 'utf8'));
    const properties = manifest.contributes.configuration.properties;

    assert.doesNotMatch(source, /127\.0\.0\.1|localhost/);
    assert.equal(properties['github-chinese.localsUrl'].default, DEFAULT_LOCALS_URL);
    assert.equal(properties['github-chinese.mainUrl'].default, DEFAULT_MAIN_URL);
});

test('打包时排除 test 目录，且提供本地联调脚本', () => {
    const ignore = fs.readFileSync(path.join(extensionRoot, '.vscodeignore'), 'utf8');
    const manifest = JSON.parse(fs.readFileSync(path.join(extensionRoot, 'package.json'), 'utf8'));

    assert.match(ignore, /^test\/\*\*$/m);
    assert.ok(manifest.scripts.preview);
    assert.ok(fs.existsSync(path.join(extensionRoot, 'test', 'local-preview.cjs')));
});

test('npm test 自包含：先编译再跑测试', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(extensionRoot, 'package.json'), 'utf8'));

    assert.equal(manifest.scripts.pretest, 'npm run compile');
});
