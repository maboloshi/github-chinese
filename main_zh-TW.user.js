// ==UserScript==
// @name         GitHub 中文化插件（繁體版）
// @namespace    https://github.com/maboloshi/github-chinese
// @description  中文化 GitHub 界面的部分菜單及內容。原作者為樓教主(http://www.52cik.com/)。
// @copyright    2021, 沙漠之子 (https://maboloshi.github.io/Blog)
// @icon         https://github.githubassets.com/pinned-octocat.svg
// @version      1.9.4.6-2026-12-13
// @author       沙漠之子
// @license      GPL-3.0
// @match        https://github.com/*
// @match        https://skills.github.com/*
// @match        https://gist.github.com/*
// @match        https://education.github.com/*
// @match        https://www.githubstatus.com/*
// @match        https://cli.github.com/*
// @require      https://raw.githubusercontent.com/maboloshi/github-chinese/gh-pages/locals_zh-TW.js?v1.9.4.6-2026-12-13
// @run-at       document-start
// @grant        GM_addStyle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_notification
// @connect      fanyi.iflyrec.com
// @supportURL   https://github.com/maboloshi/github-chinese/issues
// ==/UserScript==

(function (window, document, undefined) {
    'use strict';

    /* =========================== 全局配置常量 =========================== */
    const CONFIG = {
        LANG: 'zh-TW', // 默認語言
        DEV: false, // 默認不開啟開發者模式
        PREVIEW_ARCHIVE: false, // 默認不接管 Web Archive 存檔頁（譯文覆蓋不完整，僅供開發調試）
        PAGE_MAP: { // 站點域名 -> 類型映射
            'gist.github.com': 'gist',
            'www.githubstatus.com': 'status',
            'skills.github.com': 'skills',
            'education.github.com': 'education',
            'cli.github.com': 'cli'
        },
        SPECIAL_SITES: ['gist', 'status', 'skills', 'education', 'cli'], // 特殊站點類型
        DESC_SELECTORS: { // 簡介元素的CSS選擇器
            repository: [
                // 登錄態是獨立的 React 組件，類名形如 SidebarAbout-module_xxxx_description，
                // 不含未登錄態的 description__（#811）
                'p[class*="SidebarAbout-module_"][class*="_description"]', // 登錄態 React UI（issue #811）
                '[class*="borderGrid__"] p[class*="description__"]', // 未登錄/桌面 About 側欄
            ].join(", "),
            gist: ".gist-content [itemprop='about']"
        },
        OBSERVER_CONFIG: { // MutationObserver配置
            childList: true,
            subtree: true,
            characterData: true,
            attributeFilter: ['value', 'placeholder', 'aria-label', 'data-confirm']
        },
        TRANS_ENGINES: { // 翻譯引擎配置
            iflyrec: {
                name: '訊飛聽見',
                url: 'https://fanyi.iflyrec.com/text-translate',
                url_api: 'https://fanyi.iflyrec.com/TJHZTranslationService/v2/textAutoTranslation',
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Origin': 'https://fanyi.iflyrec.com'
                },
                getRequestData: (text) => ({
                    from: 2, // 英語
                    to: 1,   // 簡體中文
                    type: 1,
                    contents: [{ text: text }]
                }),
                responseIdentifier: 'biz[0]?.sectionResult[0]?.dst', // 翻譯結果在響應中的路徑
            },
        },
        STYLES: `
            /* 基礎樣式變量 */
            :root {
                --ghc-primary-color: #1b95e0;
                --ghc-bg-color: #f8f9fa;
                --ghc-border-color: #e1e4e8;
                --ghc-button-bg: #f6f8fa;
            }
            /* 淺色主題樣式（默認） */
            .translate-button {
                color: var(--ghc-primary-color);
                font-size: small;
                cursor: pointer;
                margin-top: 5px;
                display: inline-block;
            }
            .translation-result {
                margin-top: 10px;
                padding: 8px;
                border: 1px solid var(--ghc-border-color);
                background-color: var(--ghc-button-bg);
                border-radius: 6px;
            }
            .translation-credit {
                font-size: small;
                color: var(--ghc-primary-color);
            }
            .translation-content {
                margin-top: 5px;
                white-space: pre-wrap;
            }

            /* 暗色主題適配 - 使用 prefers-color-scheme */
            @media (prefers-color-scheme: dark) {
                :root {
                    --ghc-primary-color: #58a6ff;
                    --ghc-bg-color: #0d1117;
                    --ghc-border-color: #30363d;
                    --ghc-button-bg: #21262d;
                }
            }
        `
    };

    /* =========================== 狀態管理器 =========================== */
    const State = {
        // 功能開關
        featureSet: {
            enable_RegExp: GM_getValue("enable_RegExp", true),
            enable_transDesc: GM_getValue("enable_transDesc", true),
            enable_missedTerms: GM_getValue("enable_missedTerms", false),
            enable_onurlchange: false,
        },

        // 當前運行時狀態
        pageConfig: null,        // 當前頁面配置（null 表示無有效頁面）
        currentURL: window.location.href, // 當前頁面URL
        transEngine: 'iflyrec',  // 當前翻譯引擎
        mutationObserver: null,  // DOM變化觀察器
        observedBody: null,      // 當前觀察的頁面主體
        visitAction: null,       // 當前 Turbo 訪問動作：advance / replace / restore
        idleSweep: null,         // 恢復訪問時的空閒補掃句柄
        urlChangeHandler: null,  // 存儲URL變化處理器
        dynamicMenus: {},        // 動態菜單ID記錄
        pendingMutations: [],    // 一幀內攢下的 mutation 記錄
        mutationFlush: null,     // 已排期的批次處理句柄
        descHost: null,          // 當前描述元素，用於判斷它是否被 React 替換
        descMount: null,         // 掛在描述後面的按鈕 / 翻譯結果節點
        initDone: false,
    };

    /* =========================== 安全檢查 =========================== */

    /**
     * 檢查詞庫文件是否加載 — 未加載則拋出錯誤阻止繼續執行
     */
    function checkI18NLoaded() {
        if (typeof I18N === 'undefined') {
            alert('GitHub 漢化插件：詞庫文件 locals.js 未加載，腳本無法運行！');
            throw new Error('[GitHub 中文化插件] 詞庫文件 locals.js 未加載');
        }
    }

    /**
     * 錯誤邊界 — 包裝函數，捕獲異常避免阻斷頁面正常使用
     * @param {Function} fn - 要執行的函數
     * @param {string} label - 錯誤標籤
     * @returns {Function} 包裝後的函數
     */
    function safe(fn, label) {
        return function (...args) {
            try {
                return fn.apply(this, args);
            } catch (e) {
                console.error(`[GitHub 中文化插件] ${label} 出錯:`, e);
            }
        };
    }

    /* =========================== 初始化入口 =========================== */
    function init() {
        checkI18NLoaded();
        initLangEnv();
        injectStyles();
        setupMenuCommands();
        setupInitTrans();
        setupUrlChangeListener();
        setupTurboEvents();
        State.initDone = true;
    }

    /**
     * 初始化並保護中文語言環境
     */
    function initLangEnv() {
        // 設置初始語言
        document.documentElement.lang = CONFIG.LANG;

        // 監視語言屬性變化，防止被改回英文
        const langObserver = new MutationObserver(() => {
            // 如果檢測到語言被改回英文，重新設置
            if (document.documentElement.lang === "en") {
                document.documentElement.lang = CONFIG.LANG;
            }
        });
        langObserver.observe(document.documentElement, { attributeFilter: ['lang'] });
    }

    /**
     * 注入自定義樣式到頁面
     */
    function injectStyles() {
        GM_addStyle(CONFIG.STYLES);
    }

    /**
     * 設置初始翻譯
     *
     * 即使 @run-at document-start，Tampermonkey 注入腳本也可能晚於 DOMContentLoaded
     *（擴展冷啟動、bfcache 恢復等場景）。因此不能假設註冊監聽器時事件尚未觸發：
     * readyState 已是 interactive/complete 則直接執行，否則才註冊一次性監聽器。
     */
    function setupInitTrans() {
        function doInitTrans() {
            if (!document.body) return;
            State.currentURL = window.location.href;
            updatePageConfig('首次載入');
            if (State.pageConfig) {
                transTitle(); // 非 Turbo 站點（如 cli.github.com）不會觸發 turbo:load
                safe(traverseNode, '首次遍歷')(document.body);
                safe(mountDescButton, '描述按鈕')(true);
            }
            setupMutationObserver(); // 設置DOM變化觀察器
        }

        if (document.readyState === 'interactive' || document.readyState === 'complete') {
            // 文檔已就緒，直接執行
            doInitTrans();
        } else {
            // 等待 DOMContentLoaded
            window.addEventListener('DOMContentLoaded', doInitTrans, { once: true });
        }
    }

    /* =========================== URL 變化監聽 =========================== */
    /**
     * 設置URL變化監聽器
     * Tampermonkey 環境使用 onurlchange 事件，其他環境回退到 MutationObserver URL 檢測
     */
    function setupUrlChangeListener() {
        // 合併同一輪歷史事件，在當前事件結束後讀取最終的 URL 與 body
        let historyTimer = null;
        function scheduleHistoryRefresh() {
            if (historyTimer !== null) clearTimeout(historyTimer);
            historyTimer = setTimeout(() => {
                historyTimer = null;
                handleUrlChange();
            }, 0);
        }

        // 只處理同文檔歷史（Turbo/SPA 的 pushState 回退）。
        // bfcache 的跨文檔恢復不觸發 popstate，而且 DOM 與觀察器都原樣還原，
        // 緩存裡的文字已經是譯文——不需要也不應該再全量重翻，故不監聽 pageshow。
        window.addEventListener('popstate', scheduleHistoryRefresh);

        // Tampermonkey 環境下 window.onurlchange 為 null（支持），其他環境為 undefined
        if (State.featureSet.enable_onurlchange && window.onurlchange === null) {

            // 創建URL變化處理函數
            State.urlChangeHandler = function (event) {
                console.log("URL變化檢測 (Tampermonkey onurlchange)", event);
                handleUrlChange();
            };

            window.addEventListener('urlchange', State.urlChangeHandler);
            console.log("🛠️ 開發者模式：已啟用 onurlchange 事件監聽");
        } else {
            console.log("當前環境不支持 onurlchange 事件，使用傳統URL檢測方式");
        }
    }

    /**
     * 處理URL變化
     */
    function handleUrlChange() {
        const currentURL = window.location.href;
        const sameRoute = currentURL.split('#')[0] === State.currentURL.split('#')[0];

        // 同一路由且 body 未更換（含 bfcache 原樣恢復）：譯文與觀察器都還在，直接返回。
        // 判斷依據不是「有沒有緩存」，而是 body 是否還是我們觀察的那一個：
        // Turbo 的快照恢復會替換 body（cloneNode 丟棄監聽器），那種才需要重新遍歷與掛載。
        if (sameRoute && document.body === State.observedBody) {
            State.currentURL = currentURL;
            return;
        }

        handleTurboLoad();
    }

    /* =========================== Turbo 事件 =========================== */
    /**
     * 設置Turbo框架事件監聽
     * 處理GitHub的Turbolinks頁面切換
     */
    function setupTurboEvents() {
        // Turbo 的訪問動作：advance（點鏈接）/ replace / restore（前進後退）
        document.addEventListener('turbo:visit', event => {
            State.visitAction = event.detail?.action || null;
        });

        // 新 body 還沒插入文檔時就把觀察器掛上去：
        // React 水合把譯文寫回英文的那批變更，從第一幀就被接住
        document.addEventListener('turbo:before-render', event => {
            const newBody = event.detail?.newBody;
            if (newBody) attachMutationObserver(newBody);
        });

        document.addEventListener('turbo:render', () => handleTurboLoad());
        document.addEventListener('turbo:load', () => {
            handleTurboLoad();
            State.visitAction = null;
        });
    }

    /**
     * 恢復訪問不必同步全量遍歷：緩存快照裡已經是譯文，
     * 水合回寫的英文由預掛的觀察器接住；再安排一次空閒補掃，
     * 兜住「離開時還沒翻完」的快照，同時不阻塞渲染。
     */
    function scheduleIdleTraversal() {
        if (State.idleSweep !== null) return;
        const run = () => {
            State.idleSweep = null;
            // 等空閒期間又換頁了：新導航已經負責過，別再掃一遍
            if (State.observedBody !== document.body) return;
            safe(traverseNode, '恢復補掃')(document.body);
        };
        if (typeof window.requestIdleCallback === 'function') {
            State.idleSweep = window.requestIdleCallback(run, { timeout: 1500 });
        } else {
            State.idleSweep = setTimeout(run, 200);
        }
    }

    /**
     * 確保描述翻譯按鈕掛在該頁的描述節點後面。
     *
     * 不監控每個突變：描述節點還在、且按鈕仍是它的下一個兄弟節點時，只做兩次
     * isConnected / nextElementSibling 判斷；只有 React 換掉描述（或把按鈕挪走）才重新查詢。
     * @param {boolean} force - 載入 / 導航後強制核對一次，防止同一 body 內換了描述節點
     */
    function mountDescButton(force = false) {
        if (!State.featureSet.enable_transDesc) return;
        const pageType = State.pageConfig?.currentPageType;
        if (!pageType) return;
        const descSelector = CONFIG.DESC_SELECTORS[pageType];
        if (!descSelector) return;
        if (!force && State.descHost?.isConnected &&
            State.descHost.nextElementSibling === State.descMount) {
            return;
        }
        const mounted = transDesc(descSelector);
        State.descHost = mounted?.host || null;
        State.descMount = mounted?.mount || null;
    }

    /**
     * 處理Turbo頁面加載事件
     * 在新頁面加載後執行必要的翻譯
     */
    function handleTurboLoad() {
        if (!document.body) return;

        State.currentURL = window.location.href;
        const restoring = State.visitAction === 'restore';
        updatePageConfig('頁面導航');

        // before-render 已經掛好的觀察器直接沿用；否則在這裡兜底
        const preAttached = State.observedBody === document.body && !!State.mutationObserver;
        if (!preAttached) {
            attachMutationObserver(document.body);
        }

        if (State.pageConfig) {
            if (restoring && preAttached) {
                scheduleIdleTraversal();
            } else {
                safe(traverseNode, '導航遍歷')(document.body);
            }
        }

        if (!State.pageConfig) return;

        safe(transTitle, '標題翻譯')(); // 翻譯頁面標題
        safe(transBySelector, '選擇器翻譯')(); // 通過選擇器翻譯特定元素
        safe(mountDescButton, '描述翻譯')(true); // 翻譯頁面描述（載入/導航時強制核對一次）
    }

    /* =========================== 頁面配置管理 =========================== */

    /**
     * 更新頁面配置 — 頁面類型變化時重建 State.pageConfig
     * 同一頁面類型內只更新路徑：詞庫、正則規則和翻譯緩存都與具體路徑無關，
     * 站內翻頁（議題列表、倉庫之間）不必重新展開詞庫和重算前置過濾。
     * @param {string} trigger - 觸發更新的原因（用於調試）
     */
    function updatePageConfig(trigger) {
        const newType = detectPageType();
        if (!newType) {
            State.pageConfig = null;
        } else if (newType !== State.pageConfig?.currentPageType) {
            State.pageConfig = buildPageConfig(newType);
        } else {
            State.pageConfig.currentPath = window.location.pathname;
        }
        console.log(`【Debug】${trigger}觸發, 頁面類型為 ${State.pageConfig?.currentPageType}`);
    }

    /**
     * 構建頁面配置對象
     * @param {string} pageType - 頁面類型
     * @returns {Object} 頁面配置對象
     */
    function buildPageConfig(pageType) {
        const regexpRules = [ // 合併公共和頁面特定的正則規則
            ...(I18N[CONFIG.LANG][pageType]?.regexp || []),
            ...(I18N[CONFIG.LANG].public.regexp || [])
        ];
        return {
            currentPageType: pageType, // 當前頁面類型
            currentPath: window.location.pathname, // 當前路徑
            titleStaticDict: I18N[CONFIG.LANG][pageType]?.title?.static || {},
            titleRegexpRules: I18N[CONFIG.LANG][pageType]?.title?.regexp || [],
            staticDict: { // 合併公共和頁面特定的靜態詞典
                ...I18N[CONFIG.LANG].public.static,
                ...(I18N[CONFIG.LANG][pageType]?.static || {})
            },
            regexpRules,
            // 與 regexpRules 一一對應的「匹配時必然出現的字面量」，用於跳過不可能命中的規則
            regexpPrefilters: regexpRules.map(([pattern]) => getRequiredLiteral(pattern)),
            ignoreMutationSelectors: [ // 忽略的突變選擇器
                ...(I18N.conf.ignoreMutationSelectorPage['*'] || []),
                ...(I18N.conf.ignoreMutationSelectorPage[pageType] || [])
            ].join(', '),
            ignoreSelectors: [ // 忽略的選擇器
                ...(I18N.conf.ignoreSelectorPage['*'] || []),
                ...(I18N.conf.ignoreSelectorPage[pageType] || [])
            ].join(', '),
            ariaLabelSelectors: [ // 按頁面類型翻譯 aria-label 的選擇器
                ...(I18N.conf.ariaLabelSelectorPage?.['*'] || []),
                ...(I18N.conf.ariaLabelSelectorPage?.[pageType] || [])
            ],
            characterData: (I18N.conf.characterDataPage || []).includes(pageType), // 是否監視文本節點變化
            transSelectors: [ // 翻譯選擇器規則
                ...(I18N[CONFIG.LANG].public.selector || []),
                ...(I18N[CONFIG.LANG][pageType]?.selector || [])
            ],
            transCache: new Map(), // 當前頁面類型的翻譯結果緩存（文本 -> 譯文/false）
        };
    }

    /* =========================== 頁面類型檢測 =========================== */

    /**
     * 全局路由保留首段（與 rePagePath 的全局首段一致，並包含組織頁別名 organizations）。
     * 這些首段是站點固定路徑，不可能是賬號名 / 組織名。
     */
    const RESERVED_ROOTS = new Set([
        'home', 'dashboard', 'feed', 'copilot', 'spark', 'signup', 'account_verifications',
        'login', 'logout', 'session', 'sessions', 'password_reset', 'orgs', 'organizations',
        'explore', 'topics', 'notifications', 'watching', 'stars', 'issues', 'pulls', 'repos',
        'search', 'trending', 'showcases', 'new', 'import', 'settings', 'installations',
        'marketplace', 'apps', 'account', 'projects', 'redeem', 'discussions', 'collections',
        'sponsors', 'sponsoring', 'github-copilot', 'codespaces', 'developer', 'features',
        'security', 'sitemap', 'education', 'mcp', 'users',
    ]);

    /**
     * Turbo 導航會暫時拿掉 analytics-location。
     * 僅在元數據缺失或無法識別時按路徑回退，已有元數據仍優先。
     * 全局路由按完整首段排除，避免沒有結尾錨點的 rePagePath 把 settings-tools 當成 settings。
     */
    function isFallbackRepositoryPath(pathname) {
        const segments = pathname.split('/');
        if (segments.length < 3) return false;

        const owner = segments[1];
        const repo = segments[2];
        function isSegment(segment) {
            return /^[A-Za-z0-9._-]+$/.test(segment) && !/^\.+$/.test(segment);
        }
        if (!isSegment(owner) || !isSegment(repo)) return false;
        if (RESERVED_ROOTS.has(owner.toLowerCase())) return false;

        const extra = segments.slice(3);
        const isRoot = extra.length === 0 || (extra.length === 1 && extra[0] === '');
        if (isRoot) {
            // /<org>/enterprise_plan 與 /<org>/sponsoring 屬於組織路徑，不是倉庫根路徑
            const repoName = repo.toLowerCase();
            return repoName !== 'enterprise_plan' && repoName !== 'sponsoring';
        }
        if (extra.some(segment => segment === '' || segment === '.' || segment === '..')) return false;
        return I18N.conf.rePagePathRepo.test(pathname);
    }

    /**
     * 解析頁面的站點類型，Web Archive 的播放位址按其記錄的原始位址解析
     * @param {string} href 頁面位址
     * @param {Object<string, string>} siteMap 站點域名 → 站點類型
     * @param {boolean} previewArchive 是否接管存檔頁（開發預覽開關，見 CONFIG.PREVIEW_ARCHIVE）
     * @returns {string} 站點類型，未收錄的域名歸為 github
     */
    function resolveSite(href, siteMap, previewArchive) {
        // 播放位址形如 /web/<時間戳>[修飾符]/<原始位址>，時間戳可為 4～14 位；
        // 存檔頁的文案與現詞庫不同代，開關關閉時仍按存檔站本身判定
        const snapshot = previewArchive
            && href.match(/^https?:\/\/web\.archive\.org\/web\/\d{4,14}(?:[a-z]{2}_)?\/(https?:\/\/.+)$/i);
        const { hostname } = new URL(snapshot ? snapshot[1] : href);

        return siteMap[hostname] || 'github';
    }

    /**
     * 檢測當前頁面類型
     * @returns {string|boolean} 頁面類型或false（如果未識別）
     */
    function detectPageType() {
        const url = new URL(window.location.href);
        const { PAGE_MAP, SPECIAL_SITES } = CONFIG;
        const { hostname, pathname } = url;

        // 基礎配置
        const site = resolveSite(window.location.href, PAGE_MAP, CONFIG.PREVIEW_ARCHIVE); // 通過站點映射獲取基礎類型（存檔頁按原始位址解析）
        const isLogin = document.body.classList.contains("logged-in");
        const metaLocation = (document.head.querySelector('meta[name="analytics-location"]')?.content || '').trim();
        const metaUsable = /\/<(?:user-name|org-login)>/.test(metaLocation);

        // 頁面特徵檢測
        const isSession = document.body.classList.contains("session-authentication");
        const isHomepage = pathname === '/' && site === 'github';
        const isProfile = document.body.classList.contains("page-profile") || metaLocation === '/<user-name>';
        // 元數據優先；Turbo 暫時拿掉 analytics-location 時再按倉庫路徑回退
        const isRepository = /\/<user-name>\/<repo-name>/.test(metaLocation)
            || !!document.head.querySelector('meta[name="octolytics-dimension-repository_nwo"]')?.content
            || (!metaUsable && isFallbackRepositoryPath(pathname));
        const isOrganization = /\/<org-login>/.test(metaLocation) || /^\/(?:orgs|organizations)/.test(pathname);

        let pageType;
        // 根據頁面特徵確定頁面類型
        switch (true) { // 使用 switch(true) 模式處理多條件分支
            case isSession: // 登錄/認證頁面
                pageType = 'session-authentication';
                break;
            case SPECIAL_SITES.includes(site): // 特殊站點
                pageType = site;
                break;
            case isProfile: { // 用戶資料頁面
                const tabParam = new URLSearchParams(url.search).get('tab');
                pageType = pathname.includes('/stars') ? 'page-profile/stars'
                         : tabParam ? `page-profile/${tabParam}`
                         : 'page-profile';
                break;
            }
            case isHomepage: // 首頁/儀表盤
                pageType = isLogin ? 'dashboard' : 'homepage';
                break;
            case isRepository: { // 代碼倉庫頁面
                const repoMatch = pathname.match(I18N.conf.rePagePathRepo);
                pageType = repoMatch ? `repository/${repoMatch[1]}` : 'repository';
                break;
            }
            case isOrganization: { // 組織頁面
                const orgMatch = pathname.match(I18N.conf.rePagePathOrg);
                pageType = orgMatch ? `orgs/${orgMatch[1] || orgMatch.slice(-1)[0]}` : 'orgs';
                break;
            }
            default: { // 默認頁面類型
                const pathMatch = pathname.match(I18N.conf.rePagePath);
                pageType = pathMatch ? (pathMatch[1] || pathMatch.slice(-1)[0]) : false;
            }
        }

        // 驗證頁面類型是否有效
        if (pageType === false || !I18N[CONFIG.LANG]?.[pageType]) {
            const reason = pageType === false
                ? '路徑未匹配任何頁面規則'
                : `詞庫中缺少 "${pageType}" 的翻譯`;
            console.warn('[i18n] %s', reason, {
                url: window.location.href,
                hostname,
                pathname,
                site,
                pageType,
                isLogin,
                metaLocation
            });
            return false;
        }

        return pageType;
    }

    /* =========================== MutationObserver =========================== */

    /**
     * 處理攢下的突變批次（一幀一次）
     */
    function flushMutationBatch() {
        State.mutationFlush = null;
        if (!State.pendingMutations.length) return;

        const batch = State.pendingMutations;
        State.pendingMutations = [];
        if (!State.pageConfig) return;

        try {
            processMutations(batch);

            // React 替換描述節點時，按鈕會隨舊節點一起消失；下次批次按 isConnected 決定是否重掛。
            mountDescButton();
        } finally {
            // 本次遍歷產生的寫入會再次進入觀察器隊列，若不丟棄，下一幀會重複遍歷自己的譯文。
            // 這裡的記錄都來自同步執行的本次批次；頁面自己的異步渲染在回調之後才會發生。
            State.mutationObserver?.takeRecords();
        }
    }

    /**
     * 安排一次批次處理；沒有 requestAnimationFrame 的環境（測試/極老瀏覽器）
     * 保持同步處理，避免行為變化。
     */
    function scheduleMutationFlush() {
        if (State.mutationFlush) return;
        if (typeof window.requestAnimationFrame === 'function') {
            const id = window.requestAnimationFrame(flushMutationBatch);
            State.mutationFlush = {
                cancel() {
                    window.cancelAnimationFrame?.(id);
                },
            };
        } else {
            flushMutationBatch();
        }
    }

    /**
     * 換 body 時丟棄上一份文檔攢下的突變，避免繼續處理已斷開的節點。
     */
    function resetMutationBatch() {
        State.pendingMutations = [];
        if (State.mutationFlush) {
            State.mutationFlush.cancel();
            State.mutationFlush = null;
        }
    }

    /**
     * 創建DOM變化觀察器
     * 監聽頁面變化並觸發翻譯
     */
    function createMutationObserver() {
        return new MutationObserver(
            safe((mutations) => {
                const currentURL = window.location.href;
                // 當沒有 onurlchange 支持時，通過 Observer 檢測 URL 變化
                if (!State.urlChangeHandler && currentURL !== State.currentURL) {
                    State.currentURL = currentURL;
                    updatePageConfig("URL變化 (MutationObserver)");
                }

                State.pendingMutations.push(...mutations);
                scheduleMutationFlush();
            }, 'MutationObserver')
        );
    }

    /**
     * 把觀察器掛到指定 body 上 — 允許傳入尚未插入文檔的新 body，
     * 這樣 Turbo 換 body 時，React 水合產生的那批變更從第一幀就被接住。
     * @param {Element} body
     */
    function attachMutationObserver(body) {
        resetMutationBatch();
        State.mutationObserver?.disconnect();
        State.mutationObserver = createMutationObserver();
        State.mutationObserver.observe(body, CONFIG.OBSERVER_CONFIG);
        State.observedBody = body;
    }

    /**
     * 設置DOM變化觀察器（當前文檔 body）
     */
    function setupMutationObserver() {
        State.observedBody = null;
        if (!document.body) return;
        attachMutationObserver(document.body);
    }

    /**
     * 處理MutationObserver檢測到的變化
     * 收集突變節點、過濾忽略選擇器、對祖先-後代關係去重，僅遍歷頂層節點
     * @param {Array} mutations - 變化記錄數組
     */
    function shouldIgnoreMutationNode(node) {
        const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
        if (!element) return true;

        const ignoredSelectors = State.pageConfig?.ignoreMutationSelectors;
        return !!(ignoredSelectors && element.closest?.(ignoredSelectors));
    }

    function processMutations(mutations) {
        const nodesToProcess = new Set();

        // 收集需要處理的節點
        mutations.forEach(({ target, addedNodes, type }) => {
            if (type === 'childList' && addedNodes.length > 0) {
                // 處理新增節點
                addedNodes.forEach(node => {
                    if (!shouldIgnoreMutationNode(node)) {
                        nodesToProcess.add(node);
                    }
                });
            } else if (type === 'attributes') {
                // 處理屬性變化，target 就是元素（input / textarea 也走這裡）
                if (!shouldIgnoreMutationNode(target)) {
                    nodesToProcess.add(target);
                }
            } else if (type === 'characterData' && State.pageConfig.characterData) {
                // 處理文本變化，target 是文本節點，取其父元素
                if (!shouldIgnoreMutationNode(target)) {
                    nodesToProcess.add(target);
                }
            }
        });

        // 過濾掉祖先已在集合中的後代節點，避免重複遍歷
        const topNodes = new Set();
        nodesToProcess.forEach(node => {
            let ancestor = node.parentElement;
            let hasAncestor = false;
            while (ancestor) {
                if (nodesToProcess.has(ancestor)) {
                    hasAncestor = true;
                    return;
                }
                ancestor = ancestor.parentElement;
            }
            if (!hasAncestor) {
                topNodes.add(node);
            }
        });

        if (CONFIG.DEV) console.log("DOM變化(已過濾)", topNodes);

        // 僅遍歷頂層節點
        topNodes.forEach(node => {
            traverseNode(node);
        });
    }

    /* =========================== DOM 遍歷與節點處理 =========================== */

    /**
     * 麵包屑裡的賬號名 / 倉庫名是標識符，不是界面文案（#824）
     * 例：github.com/community/community 不應顯示成「社區 / 社區」
     * @param {Element} element
     * @returns {boolean} 是否應跳過該鏈接
     */
    function isBreadcrumbIdentifierLink(element) {
        if (element.tagName !== 'A') return false;
        if (!element.closest?.('nav[data-component="Breadcrumbs"]')) return false;

        const linkPath = element.pathname?.toLowerCase().replace(/\/+$/, '');
        if (!linkPath) return false;

        const repository = document.head
            .querySelector('meta[name="octolytics-dimension-repository_nwo"]')
            ?.content?.toLowerCase();
        if (repository) {
            const [owner] = repository.split('/');
            return linkPath === `/${owner}` || linkPath === `/${repository}`;
        }

        const segments = window.location.pathname.toLowerCase().split('/').filter(Boolean);
        if (!segments.length) return false;
        if (segments[0] === 'orgs' || segments[0] === 'organizations') {
            return !!segments[1] && linkPath === `/${segments[1]}`;
        }
        // 只有「/首段」是賬號名時首項才是標識符；notifications / settings / marketplace
        // 這類保留路徑的首段是固定路由，麵包屑裡的對應項是界面文案，不能拒翻。
        if (RESERVED_ROOTS.has(segments[0])) return false;
        return linkPath === `/${segments[0]}`;
    }

    /**
     * 遍歷節點樹並進行翻譯
     * @param {Node} rootNode - 要遍歷的根節點
     */
    function traverseNode(rootNode) {
        const start = performance.now();

        // 文本節點直接處理
        if (rootNode.nodeType === Node.TEXT_NODE) {
            handleTextNode(rootNode);
            return;
        }

        // 創建TreeWalker遍歷節點樹
        const treeWalker = document.createTreeWalker(
            rootNode,
            NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
            node => {
                if (node.nodeType === Node.ELEMENT_NODE) {
                    if (State.pageConfig.ignoreSelectors
                        && node.matches(State.pageConfig.ignoreSelectors)) {
                        return NodeFilter.FILTER_REJECT; // 跳過忽略的選擇器
                    }
                    if (isBreadcrumbIdentifierLink(node)) {
                        return NodeFilter.FILTER_REJECT; // 跳過賬號名 / 倉庫名
                    }
                }
                return NodeFilter.FILTER_ACCEPT; // 接受其他節點
            }
        );

        let currentNode;
        // 遍歷所有節點
        while ((currentNode = treeWalker.nextNode())) {
            if (currentNode.nodeType === Node.ELEMENT_NODE) {
                handleElementNode(currentNode);
            } else if (currentNode.nodeType === Node.TEXT_NODE) {
                handleTextNode(currentNode);
            }
        }

        // 性能監控
        const duration = performance.now() - start;
        if (duration > 10) {
            console.log(`節點遍歷耗時: ${duration.toFixed(2)}ms`);
        }
    }

    /**
     * 處理文本節點
     * @param {Node} node - 文本節點
     */
    function handleTextNode(node) {
        if (node.length > 500) return; // 跳過長文本節點
        // 文本域的子文本是它的默認值（用戶內容），翻了就破壞編輯器內容（#727）
        if (node.parentElement?.tagName === 'TEXTAREA') return;
        transElementAttrs(node, 'data'); // 翻譯文本內容
    }

    /**
     * 判斷元素是否需要翻譯 aria-label：tooltipped 元素，或命中當前頁面配置的選擇器。
     * @param {Element} node - 元素節點
     * @returns {boolean} 是否需要翻譯
     */
    function shouldTranslateAriaLabel(node) {
        return /tooltipped/.test(node.className)
            || (State.pageConfig?.ariaLabelSelectors || []).some(selector => node.matches?.(selector));
    }

    /**
     * 處理元素節點
     * @param {Element} node - 元素節點
     */
    function handleElementNode(node) {
        // 根據標籤類型進行不同的翻譯處理
        const tag = node.tagName;

        if (tag === "RELATIVE-TIME") { // 相對時間元素
            if (node.shadowRoot) {
                transTimeElement(node.shadowRoot);
            }
            return;
        }

        if (tag === "INPUT" || tag === "TEXTAREA") { // 輸入框和文本域
            // 標籤本身已由通用遍歷到達（不在忽略表裡），這裡只碰界面文案屬性：
            // 文本域的子文本是默認值，由 handleTextNode 攔截，不在這裡處理。
            //
            // 注意：這段在 #774（2026-08 把 input/textarea 加進忽略表）之前一直是生效的，
            // 後來被忽略表擋成死代碼、改由旁路補翻；單管線重構後又回到這裡。
            // 它翻譯 value 是長期行為，不是誤留的死代碼——不要因為“看起來走不到”就刪。
            transElementAttrs(node, 'ariaLabel'); // 可訪問名稱（佔位符之外的屏幕閱讀器文案）
            if (['button', 'submit', 'reset'].includes(node.type)) {
                // value 是按鈕文案；只有 submit 帶 name 時它同時是原生表單的提交值，
                // GitHub 現在基本不用原生表單提交，暫不特判——若遇到提交異常先查這裡
                transElementAttrs(node.dataset, 'confirm'); // 確認對話框文本
                transElementAttrs(node, 'value'); // 值屬性
            } else {
                transElementAttrs(node, 'placeholder'); // 佔位符
            }
            return;
        }

        if (tag === "OPTGROUP") { // 選項組
            transElementAttrs(node, 'label'); // 標籤文本
            return;
        }

        if (tag === "BUTTON") { // 按鈕
            transElementAttrs(node, [
                'title',
                'cancelConfirmText'
            ]);
            transElementAttrs(node.dataset, [
                'confirm', // 確認文本
                'confirmText', // 確認按鈕文本
                'confirmCancelText', // 取消按鈕文本
                'disableWith', // 禁用提示
                'visibleText'
            ]);
        }

        if (tag === "A" || tag === "SPAN") {
            transElementAttrs(node, 'title'); // 標題提示
            transElementAttrs(node.dataset, 'visibleText'); // 可見文本
        }

<<<<<<< HEAD
        // 帶有 tooltipped 樣式的元素
        if (typeof node.className === 'string' && node.className.includes('tooltipped')) {
=======
        // tooltipped 元素與詞庫按頁面配置的選擇器
        if (shouldTranslateAriaLabel(node)) {
>>>>>>> 8da7e2f (feat(cli): 按页面配置翻译 aria-label)
            transElementAttrs(node, 'ariaLabel');
        }
    }

    /* =========================== 翻譯功能 =========================== */

    /**
     * 翻譯頁面標題
     */
    function transTitle() {
        const text = document.title;
        let result = State.pageConfig.titleStaticDict[text] || '';

        // 嘗試靜態翻譯
        if (!result) {
            // 嘗試正則表達式翻譯
            for (const [pattern, replacement] of State.pageConfig.titleRegexpRules) {
                result = text.replace(pattern, replacement);
                if (result !== text) break;
            }
        }

        // 應用翻譯結果
        if (result) {
            document.title = applyCliPunctuation(text, result);
        }
    }

    /**
     * 把原文標點回填到 CLI 譯文：譯文以空格分詞，標點落在詞元邊界上。
     * 標點數與詞元數一致時按順序一一對應，否則按原文字元位置前推對齊，
     * 避免命中指令、URL、類名和版本號裡的符號。
     */
    function applyCliPunctuation(source, text) {
        if (State.pageConfig?.currentPageType !== 'cli') return text;
        const punctuation = { '.': '。', '!': '！', '?': '？', ',': '，', ':': '：', ';': '；', '→': '→' };
        const markOf = match => (match[0] === ',' && (index => {
            const breaks = [...source.slice(0, index).matchAll(/[.!?]\s+/g)];
            const last = breaks[breaks.length - 1];
            const rest = source.slice(last ? last.index + last[0].length : 0);
            const stop = rest.search(/[.!?]/);
            const segments = (stop === -1 ? rest : rest.slice(0, stop)).split(',');
            const tail = segments[segments.length - 1].trim();

            return segments.length > 1 && /\band\b/.test(tail) && !/^and\b/.test(tail);
        })(match.index) ? '、' : punctuation[match[0]]);
        const marks = [...source.matchAll(/[.!?,:;→]/g)]
            // 括号内的标点（如 "Linux — apt (Debian, Ubuntu)" 的逗号）属于并列项，不是句读
            .filter(match => !(index => {
                let depth = 0;
                for (let i = 0; i < index; i++) {
                    const ch = source[i];
                    if (ch === '(' || ch === '（') depth++;
                    else if (ch === ')' || ch === '）') depth--;
                }
                return depth > 0;
            })(match.index))
            .filter(match => match[0] !== ',' || !/^\s*\d/.test(source.slice(match.index + 1)))
            .filter(match => match[0] === '→' || !source[match.index + 1] || /\s/.test(source[match.index + 1]));
        // 句首標點屬於上一段文字（如 ". Find ..."），只補空格保持分段，不前置到譯文
        const prefix = marks.some(match => match.index === 0) && /\s/.test(source[1] || '') ? ' ' : '';
        const body = marks.filter(match => match.index > 0)
            // 譯文已自帶同一標點時不再重複回填
            .filter(match => match[0] === '→' || !text.includes(markOf(match)));
        if (!body.length) return prefix + text.trimStart();

        const tokens = text.trim().split(/\s+/);
        if (body.length === tokens.length) {
            return prefix + tokens.map((token, index) => token + markOf(body[index])).join('');
        }

        const insertions = new Map();
        for (const mark of body) {
            let at = Math.round(text.length * mark.index / Math.max(source.length, 1));
            while (at > 0 && at < text.length && !/\s/.test(text[at])) at++;
            const isArrow = mark[0] === '→';
            const insert = isArrow
                ? `${/\s/.test(source[mark.index - 1]) ? ' ' : ''}→`
                : markOf(mark);
            if (!isArrow && text[at - 1] === insert) continue; // 已有同標點時不重複
            insertions.set(at, insert); // 同一落點後出現的標點優先（末尾的逗號讓位於句號）
        }

        let result = '';
        let cursor = 0;
        for (const [at, insert] of [...insertions].sort((a, b) => a[0] - b[0])) {
            result += text.slice(cursor, at).trim() + insert;
            cursor = at;
        }
        return prefix + result + text.slice(cursor).trimStart();
    }

    function normalizeCliLookupText(text) {
        // 彎引號（行銷文案與存檔頁常用）與直引號視為同一字元，避免僅因排版差異漏譯
        return text
            .replace(/[‘’]/g, "'")
            .replace(/[“”]/g, '"')
            .replace(/[.!?,:;→]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    /**
     * 翻譯時間元素
     * @param {Element} element - 時間元素
     */
    function transTimeElement(element) {
        // 獲取時間文本
        const text = element.textContent;
        if (!text) return;
        // 移除時間文本中的"on"
        const result = text.replace(/\bon\s+/gi, (match, offset) => offset === 0 ? " " : "");
        if (result !== text) {
            element.textContent = result; // 應用翻譯
        }
    }

    /**
     * 翻譯元素的單個屬性
     * @param {Object} target - 元素對象或元素數據集
     * @param {string} attrName - 要翻譯的屬性名
     */
    function transElementAttr(target, attrName) {
        const text = target[attrName];
        if (!text) return;

        const result = transText(text);
        if (result) {
            target[attrName] = result;
        }
    }

    /**
     * 批量翻譯元素的多個屬性
     * @param {Object} target - 元素對象或元素數據集
     * @param {string|string[]} attrs - 要翻譯的屬性名或屬性名數組
     */
    function transElementAttrs(target, attrs) {
        if (Array.isArray(attrs)) {
            for (const attrName of attrs) transElementAttr(target, attrName);
        } else {
            transElementAttr(target, attrs);
        }
    }

    /**
     * 通過選擇器翻譯特定元素
     */
    function transBySelector() {
        State.pageConfig.transSelectors?.forEach(([selector, result]) => {
            const element = document.querySelector(selector);
            if (element) {
                element.textContent = result; // 應用翻譯
            }
        });
    }

    /**
     * 翻譯文本內容
     * @param {string} text - 要翻譯的文本
     * @returns {string|boolean} 翻譯後的文本或 false
     */
    function transText(text) {
        // 跳過不需要翻譯的文本：不含英文字母和 , . 的文本一律不查詞庫
        //（空文本、純數字、純中文都落在這裡；有英文的文本才可能命中詞條或正則）
        if (!/[a-zA-Z,.]/.test(text)) {
            return false;
        }

        // 清理文本：去除首尾空格和多餘空白
        const trimmedText = text.trim();
        const cleanedText = trimmedText.replace(/\xa0|[\s]+/g, ' ');

        // 獲取翻譯
        const result = fetchTransResult(cleanedText);
        if (result && result !== cleanedText) {
            return text.replace(trimmedText, applyCliPunctuation(cleanedText, result));
        }

        return false;
    }

    // 單頁翻譯結果緩存上限：文本重複率高（導航、按鈕、時間），緩存命中率遠高於隨機內容，
    // 上限只是防止長時間會話裡無限增長。
    const TRANS_CACHE_LIMIT = 5000;

    /**
     * 清空當前頁面的翻譯結果緩存 — 正則功能開關變化後必須調用，
     * 否則會命中「關閉正則時算出的未命中結果」而漏翻。
     */
    function resetTransCache() {
        if (State.pageConfig) State.pageConfig.transCache = new Map();
    }

    /**
     * 提取正則規則「一旦匹配就必然出現在文本里」的字面量，用來跳過不可能命中的規則。
     * 只認長度 >= 4 的純字母連續段，並保守放棄以下情況：
     * - 帶 i 標誌（大小寫不敏感，includes 會誤判）
     * - 任意位置的 `|`（分支不共享字面量）
     * - 前後向斷言 / 被可選量詞修飾的組（字面量可能不出現）
     * - 字面量本身後跟可選量詞（可能零次出現）
     * 返回 null 表示這條規則必須照常執行。
     * @param {RegExp} pattern
     * @returns {string|null}
     */
    function getRequiredLiteral(pattern) {
        if (!pattern || pattern.flags.includes('i')) return null;
        const source = pattern.source;
        if (source.includes('|')) return null;
        if (/\(\?<?[=!]/.test(source)) return null; // 前後向斷言一律不參與
        // 右花括號用 charCode 表示，避免測試裡按花括號配對提取函數時被字面量干擾
        const optional = char => char === '?' || char === '*' || char === String.fromCharCode(123);

        let best = '';
        let run = '';
        let inClass = false;
        const flush = end => {
            if (run.length >= 4 && !optional(source[end]) && run.length > best.length) {
                best = run;
            }
            run = '';
        };

        for (let i = 0; i < source.length; i += 1) {
            const char = source[i];
            if (char === '\\') {
                if (!inClass) flush(i); // 轉義序列不是字面量字母
                i += 1;
            } else if (inClass) {
                if (char === ']') inClass = false;
            } else if (char === '[') {
                flush(i);
                inClass = true;
            } else if (char === ')') {
                if (optional(source[i + 1])) return null; // 整個組被可選量詞修飾
                flush(i);
            } else if (char === '(' || char === '^' || char === '$') {
                flush(i);
            } else if (/[A-Za-z]/.test(char)) {
                run += char;
            } else {
                flush(i);
            }
        }
        flush(source.length);
        return best || null;
    }

    /**
     * 從詞庫獲取翻譯 — 直接讀取 State.pageConfig
     * @param {string} text - 要翻譯的文本
     * @returns {string|boolean} 翻譯結果或 false
     */
    function fetchTransResult(text) {
        if (!State.pageConfig) return false;

        const pageConfig = State.pageConfig;
        // 未命中詞條記錄依賴「每次查詢都記賬」，開啟時繞開緩存以保證行為不變（僅開發者模式）。
        const cache = State.featureSet.enable_missedTerms ? null : pageConfig.transCache;
        if (cache) {
            const cached = cache.get(text);
            if (cached !== undefined) return cached;
        }

        let result = false;

        // 靜態詞典查找；CLI 文案的空白處理與現網頁不同，未直接命中時再按歸一化文本比對
        const staticResult = pageConfig.staticDict[text]
            || (pageConfig.currentPageType === 'cli'
                ? Object.entries(pageConfig.staticDict)
                    .find(([key]) => normalizeCliLookupText(key) === normalizeCliLookupText(text))?.[1]
                : undefined);
        if (typeof staticResult === 'string') {
            MissedTermsManager.cleanup(text, pageConfig.currentPath);
            result = staticResult;
        } else if (State.featureSet.enable_RegExp) {
            // 正則規則查找：先用「必然出現的字面量」跳過不可能命中的規則
            const prefilters = pageConfig.regexpPrefilters;
            const rules = pageConfig.regexpRules;
            for (let index = 0; index < rules.length; index += 1) {
                const required = prefilters?.[index];
                if (required && !text.includes(required)) continue;
                const [pattern, replacement] = rules[index];
                const translated = text.replace(pattern, replacement);
                if (translated !== text) {
                    MissedTermsManager.cleanup(text, pageConfig.currentPath);
                    result = translated;
                    break;
                }
            }
        }

        // 記錄未命中詞條
        if (result === false && State.featureSet.enable_missedTerms) {
            MissedTermsManager.record(text, pageConfig.currentPath);
            refreshMenuStates();
        }

        if (cache) {
            if (cache.size >= TRANS_CACHE_LIMIT) cache.clear();
            cache.set(text, result);
        }

        return result;
    }

    /* =========================== 遠程翻譯 =========================== */

    /**
     * 為描述元素添加翻譯按鈕
     * @param {string} selector - 描述元素的選擇器
     * @returns {{host: Element, mount: Element}|null} 描述節點與已存在的按鈕 / 翻譯結果或新按鈕
     */
    function transDesc(selector) {
        const element = document.querySelector(selector);
        if (!element) return null;

        // 修復：安全檢查 classList.contains，避免 null sibling 時崩潰
        const nextSibling = element.nextElementSibling;
        // 已有按鈕或翻譯結果時都不再插入。showTransResult 會移除按鈕、把結果容器插到描述後面，
        // 這次插入又會觸發 MutationObserver 重掛載；只認 .translate-button 的話，每輪重掛載都會
        // 再補一個新按鈕，點一次「翻譯」就疊一層翻譯框（#811 迴歸）。
        if (nextSibling?.classList?.contains('translate-button') ||
            nextSibling?.classList?.contains('translation-result')) {
            return { host: element, mount: nextSibling };
        }

        // 創建翻譯按鈕
        const button = document.createElement('div');
        button.classList.add('translate-button');
        button.textContent = '翻譯';
        element.after(button);

        // 綁定點擊事件
        button.addEventListener('click', () => handleTransClick(button, element));
        return { host: element, mount: button };
    }

    /**
     * 處理翻譯按鈕點擊事件
     * @param {Element} button - 翻譯按鈕元素
     * @param {Element} element - 要翻譯的元素
     */
    function handleTransClick(button, element) {
        if (button.disabled) return;
        button.disabled = true; // 防止重複點擊

        const descText = element.textContent.trim();
        if (!descText) {
            button.disabled = false;
            return;
        }

        // 發起遠程翻譯請求
        requestRemoteTrans(descText)
            .then(result => {
                showTransResult(element, button, result);
            })
            .catch(error => {
                console.error('翻譯失敗:', error);
                button.disabled = false; // 啟用按鈕以允許重試
            });
    }

    /**
     * 顯示翻譯結果
     * @param {Element} element - 原始元素
     * @param {Element} button - 翻譯按鈕
     * @param {string} result - 翻譯結果
     */
    function showTransResult(element, button, result) {
        const { name, url } = CONFIG.TRANS_ENGINES[State.transEngine];

        // 創建結果容器 — 結構與不可信文本分離，防止 XSS
        const resultContainer = document.createElement('div');
        resultContainer.className = 'translation-result';
        resultContainer.innerHTML = `
            <span class="translation-credit">
                由 <a target='_blank' href='${url}'>${name}</a> 翻譯👇
            </span>
            <br/>
            <div class="translation-content"></div>
        `;

        // API 響應文本使用 textContent，禁止 HTML 解析
        resultContainer.querySelector('.translation-content').textContent = result;

        // 移除按鈕並顯示結果
        button.remove();
        element.after(resultContainer);
        State.descMount = resultContainer;
    }

    /**
     * 請求遠程翻譯API
     * @param {string} text - 要翻譯的文本
     * @returns {Promise} 返回翻譯結果的Promise
     */
    function requestRemoteTrans(text) {
        return new Promise((resolve, reject) => {
            const engine = CONFIG.TRANS_ENGINES[State.transEngine];
            const { url_api, method, headers, getRequestData, responseIdentifier } = engine;

            // 準備請求數據
            const requestData = getRequestData(text);

            // 使用GM_xmlhttpRequest發起跨域請求
            GM_xmlhttpRequest({
                method: method,
                url: url_api,
                headers: headers,
                data: method === 'POST' ? JSON.stringify(requestData) : null,
                params: method === 'GET' ? requestData : null, // For GET requests
                timeout: 10000, // 10秒超時
                onload: (res) => {
                    try {
                        const response = JSON.parse(res.responseText);
                        // 從響應中提取翻譯結果
                        const result = getNestedProperty(response, responseIdentifier);
                        if (result) {
                            resolve(result);
                        } else {
                            reject(new Error('翻譯結果無效'));
                        }
                    } catch (err) {
                        reject(err);
                    }
                },
                onerror: (err) => {
                    reject(err);
                }
            });
        });
    }

    /**
     * 安全獲取嵌套對象屬性
     * 支持路徑格式如 'biz[0]?.sectionResult[0]?.dst'
     *   - '?.' 在路徑中作為可選鏈標記被忽略，實際按強制訪問處理
     * @param {Object} obj - 目標對象
     * @param {string} path - 屬性路徑
     * @returns {*} 屬性值或 undefined
     */
    function getNestedProperty(obj, path) {
        // 移除路徑中的 ?. 標記（訊飛API返回的路徑表示可選，但此處按強制處理）
        const cleanPath = path.replace(/\?\./g, '.');
        return cleanPath.split('.').reduce((acc, part) => {
            if (!acc) return undefined;
            const match = part.match(/^(\w+)(?:\[(\d+)\])?$/);
            if (!match) return undefined;
            const key = match[1];
            const index = match[2];
            // 處理數組索引或對象屬性
            return index !== undefined ? acc[key]?.[index] : acc[key];
        }, obj);
    }

    /* =========================== 未命中詞條管理器 =========================== */
    const MissedTermsManager = {
        /**
         * 未命中詞條數據結構（簡潔模式）
         * {
         *   [pathname]: {
         *     "原始文本1": "",
         *     "原始文本2": "",
         *     ...
         *   }
         * }
         */
        data: GM_getValue("missedTerms", {}),

        /**
         * 記錄未命中詞條
         * @param {string} text - 未翻譯的文本
         * @param {string} path - 當前頁面路徑
         */
        record(text, path) {
            if (!path) return false;
            if (!this.data[path]) {
                this.data[path] = {};
            }

            // 使用對象存儲，保持簡潔
            if (!(text in this.data[path])) {
                this.data[path][text] = "";
                this.save();
                return true; // 新增詞條
            }
            return false; // 詞條已存在
        },

        /**
         * 清理已命中的詞條
         * @param {string} text - 已翻譯的文本
         * @param {string} path - 當前頁面路徑
         */
        cleanup(text, path) {
            if (!path) return false;
            if (this.data[path] && text in this.data[path]) {
                delete this.data[path][text];

                // 如果該路徑下沒有詞條了，刪除路徑條目
                if (Object.keys(this.data[path]).length === 0) {
                    delete this.data[path];
                }
                this.save();
                return true;
            }
            return false;
        },

        /**
         * 獲取所有未命中詞條
         * @returns {Object} 未命中詞條數據
         */
        getAll() {
            return this.data;
        },

        /**
         * 按路徑獲取詞條
         * @param {string} path - 頁面路徑
         * @returns {Object} 該路徑下的詞條對象
         */
        getByPath(path) {
            return this.data[path] || {};
        },

        /**
         * 獲取所有詞條的文本數組（按路徑分組）
         * @returns {Array} 格式為 [{path, terms: []}, ...]
         */
        getAllTermsArray() {
            return Object.entries(this.data).map(([path, terms]) => ({
                path,
                terms: Object.keys(terms)
            }));
        },

        /**
         * 清空所有詞條
         */
        clearAll() {
            this.data = {};
            this.save();
        },

        /**
         * 清空指定路徑的詞條
         * @param {string} path - 頁面路徑
         */
        clearPath(path) {
            if (this.data[path]) {
                delete this.data[path];
                this.save();
            }
        },

        /**
         * 獲取統計信息
         * @returns {Object} 統計信息
         */
        getStats() {
            const paths = Object.keys(this.data);
            const totalTerms = paths.reduce((sum, path) =>
                sum + Object.keys(this.data[path]).length, 0
            );
            return { totalPaths: paths.length, totalTerms: totalTerms };
        },

        /**
         * 導出數據
         * @returns {Object} 導出數據
         */
        exportData() {
            const data = this.data;
            const stats = this.getStats();
            return {
                metadata: {
                    exportedAt: new Date().toISOString(),
                    version: "1.0",
                    ...stats
                },
                data
            };
        },

        /**
         * 保存數據到存儲
         */
        save() {
            GM_setValue("missedTerms", this.data);
        }
    };

    /* =========================== 用戶菜單 =========================== */

    /**
     * 1. 動態菜單管理
     */
    function refreshMenuStates() {
        // 註銷所有動態菜單
        Object.values(State.dynamicMenus).forEach(id => GM_unregisterMenuCommand(id));
        State.dynamicMenus = {};

        // 僅開發者模式下顯示未命中詞條相關菜單
        if (!CONFIG.DEV) return;

        // 切換菜單
        const toggleLabel = `${State.featureSet.enable_missedTerms ? "禁用" : "啟用"} 未命中詞條記錄`;
        State.dynamicMenus.toggle = GM_registerMenuCommand(toggleLabel, () => {
            const newState = !State.featureSet.enable_missedTerms;
            State.featureSet.enable_missedTerms = newState;
            GM_setValue("enable_missedTerms", newState);

            if (!newState) {
                MissedTermsManager.clearAll();
                GM_notification("未命中詞條記錄已禁用，所有記錄已清空");
            } else {
                GM_notification("未命中詞條記錄已啟用");
            }

            refreshMenuStates();
        });

        // 啟用 + 有詞條時顯示導出和清空菜單
        if (State.featureSet.enable_missedTerms) {
            const stats = MissedTermsManager.getStats();
            const hasData = stats.totalTerms > 0;

            if (hasData) {
                // 導出菜單
                State.dynamicMenus.export = GM_registerMenuCommand(
                    `📥 導出未命中詞條 (${stats.totalTerms}條)`,
                    () => {
                        const exportData = MissedTermsManager.exportData();
                        const blob = new Blob([JSON.stringify(exportData, null, 2)], {
                            type: "application/json"
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `GitHub_未命中詞條_${new Date().toISOString().split('T')[0]}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                    }
                );

                // 清空菜單
                State.dynamicMenus.clear = GM_registerMenuCommand(
                    "🗑️ 清空未命中詞條",
                    () => {
                        if (confirm(`確定要清空所有未命中詞條嗎？\n共 ${stats.totalPaths} 個頁面，${stats.totalTerms} 個詞條`)) {
                            MissedTermsManager.clearAll();
                            GM_notification("未命中詞條記錄已清空");
                            refreshMenuStates();
                        }
                    }
                );

                // 查看統計菜單
                State.dynamicMenus.stats = GM_registerMenuCommand(
                    "📊 查看統計",
                    () => {
                        const s = MissedTermsManager.getStats();
                        GM_notification({
                            title: "未命中詞條統計",
                            text: `頁面數: ${s.totalPaths}\n詞條數: ${s.totalTerms}`,
                            timeout: 5000
                        });
                    }
                );
            }
        }
    }

    /**
     * 2. 靜態菜單創建
     * @param {Object} config - 菜單配置
     */
    function createMenuCommand(config) {
        const { label, key, callback } = config;
        let menuId;

        // 生成菜單標籤（根據當前狀態）
        const getMenuLabel = () =>
            `${State.featureSet[key] ? "禁用" : "啟用"} ${label}`;

        // 切換功能狀態
        const toggle = () => {
            const newState = !State.featureSet[key];
            // 保存到存儲
            GM_setValue(key, newState);
            State.featureSet[key] = newState;
            // 顯示通知
            GM_notification(`${label}已${newState ? '啟用' : '禁用'}`);

            // 執行回調
            callback?.(newState);

            // 重新註冊菜單（更新標籤）
            GM_unregisterMenuCommand(menuId);
            menuId = GM_registerMenuCommand(getMenuLabel(), toggle);
        };

        // 初始註冊菜單
        menuId = GM_registerMenuCommand(getMenuLabel(), toggle);
    }

    /**
     * 3. 主菜單設置
     */
    function setupMenuCommands() {
        const menuConfigs = [
            {
                label: "正則功能",
                key: "enable_RegExp",
                callback: (enabled) => {
                    // 緩存裡可能存著「關閉正則時算出的未命中結果」，切換後必須先失效
                    resetTransCache();
                    if (enabled && State.pageConfig) safe(traverseNode, '菜單觸發遍歷')(document.body);
                }
            },
            {
                label: "描述翻譯",
                key: "enable_transDesc",
                callback: (enabled) => {
                    if (enabled) {
                        mountDescButton(true);
                    } else {
                        // 禁用描述翻譯，移除按鈕；重掛由 mountDescButton 的特性檢查擋住
                        document.querySelector('.translate-button')?.remove();
                        State.descHost = null;
                        State.descMount = null;
                    }
                }
            }
        ];

        // 為每個配置創建靜態菜單
        menuConfigs.forEach(config => createMenuCommand(config));

        // 初始化動態菜單
        refreshMenuStates();
    }

    /* =========================== 啟動 =========================== */
    init();
})(window, document);
