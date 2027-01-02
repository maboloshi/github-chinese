#!/usr/bin/env node
// 检查暂存文件是否符合 Prettier 规则（提交前钩子用），规则见 .prettierrc.json
const { execFileSync } = require('node:child_process');
const prettier = require('prettier');

const stagedFiles = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'], {
    encoding: 'utf8',
})
    .split('\0')
    .filter(Boolean);

async function main() {
    const badFiles = [];

    for (const file of stagedFiles) {
        const info = await prettier.getFileInfo(file);

        if (info.ignored || !info.inferredParser) {
            continue;
        }

        // 比对暂存区内容，避免未暂存的改动干扰判断
        const source = execFileSync('git', ['show', `:${file}`], { encoding: 'utf8' });
        const options = (await prettier.resolveConfig(file)) || {};

        if (!(await prettier.check(source, { ...options, filepath: file }))) {
            badFiles.push(file);
        }
    }

    if (badFiles.length === 0) {
        return;
    }

    console.error('以下文件的格式不符合 Prettier 规则：');
    for (const file of badFiles) {
        console.error(`  ${file}`);
    }
    console.error('请执行 npm run format 后重新提交。');
    process.exitCode = 1;
}

main();
