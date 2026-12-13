# GitHub 中文化 (VS Code 扩展)

[![license GPL-3.0](https://img.shields.io/github/license/maboloshi/github-chinese?style=flat-square&label=License)](https://opensource.org/licenses/GPL-3.0)

一键安装 GitHub 扩展，实现 VS Code 集成浏览器中 GitHub 网页的中文化。

## 工作原理

- 扩展启用 VS Code 的 proposed `browser` API（`vscode.window.browserTabs` + `startCDPSession()`）
- 在扩展宿主侧从 [南大镜像](https://mirror.nju.edu.cn/github-chinese/) 拉取词库 `locals.js` 与主脚本 `main.user.js`，规避页面 CORS 限制
- 通过 CDP `Page.addScriptToEvaluateOnNewDocument` 直接注入源码（非 eval），绕过 github.com 的 CSP 限制（IBE 因使用 `new Function` 被 CSP 拦截）
- 注入内容内置 GM_* 兼容层与 document-end 语义（等 `DOMContentLoaded` 后执行）

## 先决条件

### 添加启动参数

VS Code 必须带 `--enable-proposed-api maboloshi.github-chinese` 参数启动，否则无法使用 browser API。

<details>
<summary>带参数启动 VS Code 的方式</summary>

- 打开[运行对话框](https://learn.microsoft.com/windows/advanced-settings/modern-run)，输入：

  ```cmd
  "%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe" --enable-proposed-api maboloshi.github-chinese
  ```
  
- 或修改[“开始”菜单](https://www.microsoft.com/zh-cn/windows/tips/start-menu)的 VS Code 快捷方式，在 `目标` 字段末尾追加 [COMMAND_LINE_ARGUMENTS](https://learn.microsoft.com/openspecs/windows_protocols/ms-shllink/17b69472-0f34-4bcf-b290-eccdb8de224b)：

  ```cmd
   --enable-proposed-api maboloshi.github-chinese
  ```
  
  然后从“开始”菜单启动

</details>

## 安装方式

### 方案一：从 GitHub Actions 下载（推荐）

> 该方案需要登录 GitHub 账号，若你没有账号，请使用 [方案二](#方案二从源码构建)

1. 打开本仓库的 [Actions](https://github.com/maboloshi/github-chinese/actions/workflows/build-vscode-extension.yml) 页面

2. 选择最近一次成功运行的 workflow

3. 滚动到页面底部，在 **Artifacts** 区域下载 `github-chinese-extension.vsix`

4. 在 VS Code 中按 `Ctrl+Shift+P` 打开命令面板

5. 输入 `Extensions: Install from VSIX...` 并选择刚才下载的 `.vsix` 文件

6. 安装完成后，在 VS Code 集成浏览器中刷新 GitHub 页面即可生效

### 方案二：从源码构建

#### 环境要求

- [Git](https://git-scm.cn/install) （可选，用于克隆仓库，若不打算安装 Git ，请自行将仓库下载至本地）

- [NodeJS](https://nodejs.org)

#### 构建步骤

在 PowerShell 中执行以下代码：

```shell
git clone https://github.com/maboloshi/github-chinese.git # 克隆仓库

# 若你的网络环境无法访问 GitHub 克隆仓库，请自行寻找加速器等解决

cd github-chinese/vscode-extension # 进入插件目录

npm install # 安装依赖

# 若你的网络环境缓慢，请使用这行命令：

# npm install --registry=https://registry.npmmirror.com

npx @vscode/vsce package # 打包插件
```

构建完成后，按方案一的第 4-5 步安装生成的 `.vsix` 文件。

> [!NOTE]
> 本扩展尚未上架 [VS Code 市场](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace#_find-and-install-an-extension)，需通过 [源码构建](#方案二从源码构建) 或从 [Actions](https://github.com/maboloshi/github-chinese/actions/workflows/build-vscode-extension) 下载 VSIX 安装。

## 命令

- `GitHub 中文化: 检查注入状态` — 查看 browser API 可用性、注入标签数与词库加载状态
- `GitHub 中文化: 刷新集成浏览器注入` — 重新拉取词库/主脚本并重新注入所有已打开的集成浏览器标签

## 词库来源

默认从[南大镜像](https://mirror.nju.edu.cn/github-chinese/)加载，可用以下方式覆盖（优先级由高到低）：

1. 环境变量 `GITHUB_CHINESE_LOCALS_URL` / `GITHUB_CHINESE_MAIN_URL`
2. 设置 `github-chinese.localsUrl` / `github-chinese.mainUrl`
3. 内置默认镜像地址

## 本地联调

改动词库或脚本后，无需修改源码即可用工作区的文件验证：

```shell
cd vscode-extension
npm install                # 首次运行需安装依赖
npm test                   # 单元测试（会自动先编译）
npm run preview            # 起回环服务并启动隔离的 VS Code 窗口
npm run preview -- --no-launch   # 只起服务，自行启动 VS Code
```

脚本会把仓库根目录的 `locals.js`、`main.user.js` 通过 `http://127.0.0.1:18765/` 提供给扩展，并以环境变量方式启动带 `--enable-proposed-api` 的 VS Code。在新窗口的集成浏览器打开 `https://cli.github.com/`（或其他 GitHub 页面）即可看到工作区里的最新译文。

> 需先安装包含本机改动的新版扩展（`npm run package` 后安装生成的 VSIX），`preview` 复用的是已安装的扩展。

- 端口可用 `--port` 指定
- 未自动找到 VS Code 时，用环境变量 `VSCODE_BIN` 指定可执行文件路径
- 执行 `GitHub 中文化: 刷新集成浏览器注入` 可让改动立即生效，无需重启

## 常见问题

### 为什么打开 GitHub 页面没有汉化？

请检查以下几点：

1. **确认已安装依赖扩展**：Integrated Browser Extensions 必须已安装并启用
2. **确认启动参数正确**：VS Code 必须带 `--enable-proposed-api boylett.integrated-browser-extensions` 参数启动
3. **确认扩展已启用**：在扩展面板中确认 `GitHub 中文化` 扩展已启用
4. **刷新页面**：在 VS Code 的集成浏览器中按 `Ctrl+R` 或 `F5` 刷新页面
5. **重启 VS Code**：尝试完全退出并重新启动 VS Code

## 调试

[打开扩展开发宿主窗口](https://code.visualstudio.com/api/get-started/your-first-extension#debugging-the-extension)。

下文用到的开发脚本依赖仓库根目录的开发依赖，先执行一次 `npm i`。

### 联调本地脚本

扩展默认从[南大镜像](https://mirror.nju.edu.cn/github-chinese/)拉取词库与主脚本，改了本地脚本看不到效果。联调时把 [`src/extension.ts`](./src/extension.ts) 顶部的两个地址指向本地静态服务：

```ts
const LOCALS_URL = 'http://127.0.0.1:18765/locals.js';
const MAIN_URL = 'http://127.0.0.1:18765/main.user.js';
```

在仓库根目录用 Node 起一个静态服务：

```shell
node script/serve-static.cjs
```

默认监听 <http://127.0.0.1:18765/>，可用第一个参数改端口。再在集成浏览器中打开 GitHub 页面。脚本源码在扩展激活时缓存，更改后需刷新注入：

```vscode
GitHub 中文化: 刷新集成浏览器注入
```

在集成浏览器中查看已打开的 GitHub 网页（如果未更新翻译就刷新）或打开新的 GitHub 网页，以查看更改后的脚本的翻译效果。

### 预览 Web Archive 存档页的译文

存档页的文案停留在 2020/2023 代，与现行词库并不同代，译文覆盖不完整，所以 `PREVIEW_ARCHIVE` 默认关闭、不面向最终用户。需要查看存档页译文时：

1. 在仓库根目录打开开关：

   ```shell
   node script/toggle-preview-archive.cjs on
   ```

   它只替换四个脚本里 `PREVIEW_ARCHIVE` 的布尔值，注释与格式原样保留。`status` 查看当前值，提交前用 `off` 改回。

   脚本|位置
   ----|----
   [`main.user.js`](../main.user.js)<br>[`main_zh-TW.user.js`](../main_zh-TW.user.js)<br>[`main(nju.edu).user.js`](../main(nju.edu).user.js)|`CONFIG` 中的 `PREVIEW_ARCHIVE`
   [`main(greasyfork).user.js`](../main(greasyfork).user.js)|脚本级常量 `PREVIEW_ARCHIVE`（该变体没有 `CONFIG`）

2. 按上一节指向本地服务，打开存档页，例如 <https://web.archive.org/web/20200212183958/https://cli.github.com/>
3. 打开[集成浏览器控制台](https://code.visualstudio.com/docs/debugtest/integrated-browser?referrer=vsc-search#_developer-tools)：
   - 若出现 `【Debug】…触发, 页面类型为 cli` 则说明已生效
   - 若显示 `undefined` 则说明 `PREVIEW_ARCHIVE` 未启用

扩展用 CDP `Page.addScriptToEvaluateOnNewDocument` 在文档创建前注入，脚本读到的是 `/web/<时间戳>/<原始地址>` 形式的播放地址，这正是这个开关存在的场景。

> [!NOTE]
> 开关只用于开发预览。提交前执行 `node script/toggle-preview-archive.cjs off` 改回；忘了改也会被提交前的钩子与测试拦下。
