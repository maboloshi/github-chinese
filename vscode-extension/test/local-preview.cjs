#!/usr/bin/env node
'use strict';

/**
 * 本地联调：把仓库根目录的 locals.js / main.user.js 通过回环地址提供给扩展，
 * 并以 GITHUB_CHINESE_LOCALS_URL / GITHUB_CHINESE_MAIN_URL 启动一个隔离的 VS Code 窗口。
 *
 * 用法：
 *   node test/local-preview.cjs              # 起服务 + 启动 VS Code
 *   node test/local-preview.cjs --no-launch  # 只起服务，自己手动启动 VS Code
 *   node test/local-preview.cjs --port 18765
 *
 * 打开集成浏览器访问 https://cli.github.com/ 即可看到工作区里的最新译文。
 */

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const repoRoot = path.resolve(__dirname, '..', '..');
const files = {
    '/locals.js': path.join(repoRoot, 'locals.js'),
    '/main.user.js': path.join(repoRoot, 'main.user.js'),
};

function findVsCode() {
    if (process.env.VSCODE_BIN) {
        return process.env.VSCODE_BIN;
    }

    const candidates =
        process.platform === 'win32'
            ? [
                  path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code', 'Code.exe'),
                  path.join(process.env.ProgramFiles || '', 'Microsoft VS Code', 'Code.exe'),
              ]
            : process.platform === 'darwin'
              ? ['/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code']
              : ['/usr/share/code/code', '/usr/bin/code', '/snap/bin/code'];

    return candidates.find(candidate => candidate && fs.existsSync(candidate)) || null;
}

function launchVsCode(binary, env) {
    const userDataDir = path.join(os.tmpdir(), `github-chinese-preview-${Date.now()}`);
    const args = [
        '--new-window',
        `--user-data-dir=${userDataDir}`,
        // 复用已安装的扩展；隔离的 profile 才能让 --enable-proposed-api 生效
        `--extensions-dir=${path.join(os.homedir(), '.vscode', 'extensions')}`,
        '--enable-proposed-api',
        'maboloshi.github-chinese',
        '--enable-proposed-api',
        'boylett.integrated-browser-extensions',
    ];
    const child = spawn(binary, args, { env, detached: true, stdio: 'ignore' });
    child.unref();
    return { userDataDir, pid: child.pid };
}

async function main() {
    const argv = process.argv.slice(2);
    const options = { port: 18765, launch: true };
    for (let index = 0; index < argv.length; index++) {
        const arg = argv[index];
        if (arg === '--no-launch') {
            options.launch = false;
        } else if (arg === '--port') {
            options.port = Number(argv[++index]);
        } else if (arg === '--help' || arg === '-h') {
            options.help = true;
        } else {
            throw new Error(`未知参数：${arg}`);
        }
    }
    if (!options.help && (!Number.isInteger(options.port) || options.port <= 0)) {
        throw new Error(`端口无效：${options.port}`);
    }

    if (options.help) {
        console.log('用法：node test/local-preview.cjs [--port 18765] [--no-launch]');
        return;
    }

    for (const [route, filePath] of Object.entries(files)) {
        if (!fs.existsSync(filePath)) {
            throw new Error(`缺少文件：${filePath}`);
        }
        console.log(`[preview] ${route} -> ${filePath} (${fs.statSync(filePath).size} 字节)`);
    }

    const server = http.createServer((request, response) => {
        const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
        const filePath = files[pathname];
        if (!filePath) {
            response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            response.end(`未提供该路径：${pathname}\n可用：${Object.keys(files).join(', ')}`);
            console.log(`[preview] 404 ${pathname}`);
            return;
        }
        fs.readFile(filePath, (error, content) => {
            if (error) {
                response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
                response.end(String(error.message));
                console.log(`[preview] 500 ${pathname} ${error.message}`);
                return;
            }
            response.writeHead(200, {
                'Content-Type': 'text/javascript; charset=utf-8',
                'Cache-Control': 'no-store',
                'Access-Control-Allow-Origin': '*',
            });
            response.end(content);
            console.log(`[preview] 200 ${pathname} ${content.length} 字节`);
        });
    });
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(options.port, '127.0.0.1', resolve);
    });

    const baseUrl = `http://127.0.0.1:${options.port}`;
    const env = {
        ...process.env,
        GITHUB_CHINESE_LOCALS_URL: `${baseUrl}/locals.js`,
        GITHUB_CHINESE_MAIN_URL: `${baseUrl}/main.user.js`,
    };
    console.log(`[preview] 词库服务已启动：${baseUrl}/locals.js`);

    const binary = options.launch ? findVsCode() : null;
    if (!binary) {
        if (options.launch) {
            console.log('[preview] 未找到 VS Code，可用 VSCODE_BIN 指定可执行文件，或加 --no-launch 手动启动。');
        } else {
            console.log('[preview] 已按 --no-launch 跳过启动 VS Code。手动启动时带上以下环境变量：');
        }
        console.log(`  GITHUB_CHINESE_LOCALS_URL=${env.GITHUB_CHINESE_LOCALS_URL}`);
        console.log(`  GITHUB_CHINESE_MAIN_URL=${env.GITHUB_CHINESE_MAIN_URL}`);
        console.log('[preview] 按 Ctrl+C 停止服务。');
        return;
    }

    const { userDataDir, pid } = launchVsCode(binary, env);
    console.log(`[preview] 已启动 VS Code（pid ${pid}，隔离配置目录 ${userDataDir}）`);
    console.log('[preview] 在新窗口的集成浏览器打开 https://cli.github.com/ 查看效果；按 Ctrl+C 停止服务。');
}

process.on('SIGINT', () => {
    console.log('\n[preview] 已停止');
    process.exit(0);
});

main().catch(error => {
    console.error(`[preview] 失败：${error.message}`);
    process.exit(1);
});
