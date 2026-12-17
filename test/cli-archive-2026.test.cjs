const { testCliArchiveTranslations } = require('./helpers/cli-archive.cjs');

// 2026-05～2026-09 的过渡版 CLI 首页在顶部挂了一条 Copilot CLI 横幅，2026-10 起撤下。
// 横幅文字同时出现在 aria-label 与可见 span 中，这里验证可见文案能被词库命中。
testCliArchiveTranslations({
    title: '覆盖 2026 过渡版 CLI 存档页横幅',
    missingMessage: '缺少 2026 过渡版存档页横幅译文',
    sources: ['Are you looking for a terminal agent? Check out GitHub Copilot CLI'],
});
