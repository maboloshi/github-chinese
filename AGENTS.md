# AGENTS.md

## 代码格式

脚本与测试的格式由 [Prettier](https://prettier.io/) 统一，规则见 [`.prettierrc.json`](./.prettierrc.json)，忽略范围见 [`.prettierignore`](./.prettierignore)。

在仓库根目录执行：

```shell
npm install           # 首次执行，安装 devDependencies
npm run format        # 按规则自动修正工作区文件
npm run format:check  # 只检查、不修改
```

主要规则：

- 缩进：JS/TS 4 空格；JSON、YAML 2 空格；`vscode-extension/.vscode/*.json` 保留 4 空格
- 单引号、语句末尾分号、多行结构尾随逗号
- 箭头函数单参数不加括号
- `main*.js`、`locals*.js`、`test/fixtures/` 与除本文件外的 `*.md` 不纳入格式化，改这些文件时沿用原有排版

仓库自带提交前钩子，首次使用需启用一次：

```shell
git config core.hooksPath .githooks
```

启用后，提交时会用 Prettier 检查暂存文件的格式；`git commit --no-verify` 可临时跳过。

在 VS Code 中手动格式化时，工作区已在 `.vscode/settings.json` 把 Prettier 设为 JSON/JSONC/TS/JS/YAML 的默认格式化程序，打开仓库时 `.vscode/extensions.json` 会推荐安装 Prettier 扩展。不要用内置的 JSON 格式化：它会把所有非空数组拆成多行，和 Prettier 的结果冲突。

CI 的 `.github/workflows/format.yml` 会在推送与 PR 时执行 `npm run format:check`，格式不符会直接失败。
