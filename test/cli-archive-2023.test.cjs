const { testCliArchiveTranslations } = require('./helpers/cli-archive.cjs');

// 2023 代存档页（2020-09「out of beta」改版后的 CLI 首页）文案。这代一直沿用到
// 2026-04，缺词条会同时影响这期间的存档页。
testCliArchiveTranslations({
    title: '覆盖 2023 代 CLI 存档页的文案',
    missingMessage: '缺少 2023 代存档页译文',
    sources: [
        'GitHub CLI is out of beta!',
        'Install for Linux',
        // 页面标题不带连字符，与词库里的 Enterprise-ready 是两条不同词条
        'Enterprise ready',
    ],
});
