/* 本地补充/覆盖词库：在 locals.js 之后、main.js 之前运行。
 * 只写需要新增或修改的词条，以后换新词库也不会丢。
 */
(() => {
    const zh = I18N?.["zh-CN"];
    if (!zh) return;

    // 上游词库漏掉的 Active
    const publicStatic = zh.public?.static;
    if (publicStatic && !publicStatic["Active"]) {
        publicStatic["Active"] = "活跃";
    }

    // 公共词库已确认需要修正的词条
    if (publicStatic) {
        Object.assign(publicStatic, {
            "Failed to fetch data,": "数据获取失败，",
            "Contact Support": "联系 GitHub 支持团队",
            "Whoa there!": "慢着！",
            "You opened this issue": "您创建了此议题",
            "You opened this pull request": "您创建了此拉取请求",
            "You commented on and opened this issue": "您创建并评论了此议题",
            "You commented on and opened this pull request": "您创建并评论了此拉取请求",
            "You were mentioned on and opened this pull request": "您在此拉取请求中被提及并创建了它",
            "You are assigned to and opened this pull request": "您创建并被指派处理此拉取请求",
            "Direct agents from issue to merge": "让智能体主导从议题到合并的全流程",
            "MCP Registry": "MCP 注册表",
            "Enforce quality at merge": "在合并时强制执行质量标准",
            "Secret protection": "机密保护",
            "Stop leaks before they start": "防泄露于未然",
            "BY COMPANY SIZE": "按企业规模",
            "BY USE CASE": "按使用场景",
            "View all use cases": "查看全部使用场景",
            "BY INDUSTRY": "按行业",
            "MCP registry": "MCP 注册表",
        });
    }

    // 第二批：全量审计后确认的公共词条修正
    if (publicStatic) {
        Object.assign(publicStatic, {
            "Unstar": "取消星标",
            "Try again": "重试",
            "Search results": "搜索结果",
            "Apply Suggestion": "应用建议",
            "Close and comment": "关闭并评论",
            "Reopen and comment": "重新打开并评论",
            "Reopen with comment": "重新打开并评论",
            "Enabled": "已启用",
            "Copy to clipboard": "复制到剪贴板",
            "Filter to open issues, pull requests, and discussions": "筛选未关闭的议题、拉取请求和讨论",
            "Create a new saved reply": "创建新的已保存回复",
            "Alerts": "警报",
            "Quote": "引用",
            "Choose repositories to chat about.": "选择要聊天的仓库。",
            "Add single comment": "添加单条评论",
            "Comment on this commit": "评论此提交",
            "Partners": "合作伙伴",
            "to search": "搜索",
        });
    }

    // 页面专属词库会覆盖公共词库，第一批修正也要同步到对应页面
    const pageOverrides = {
        "repository-public": {
            "Contact Support": "联系 GitHub 支持团队",
        },
        "repository/issues": {
            "You opened this issue": "您创建了此议题",
            "You commented on and opened this issue": "您创建并评论了此议题",
        },
        "repository/pulls": {
            "You opened this pull request": "您创建了此拉取请求",
            "You commented on and opened this pull request": "您创建并评论了此拉取请求",
        },
        "repository/commit": {
            "You commented on and opened this issue": "您创建并评论了此议题",
        },
        "homepage": {
            "MCP Registry": "MCP 注册表",
        },
        "mcp": {
            "MCP Registry": "MCP 注册表",
        },
    };

    Object.entries(pageOverrides).forEach(([pageKey, entries]) => {
        const staticDict = zh[pageKey]?.static;
        if (staticDict) Object.assign(staticDict, entries);
    });

    // 第二批：页面专属词条修正 + Copilot 首页补译
    const pageOverrides2 = {
        "repository": {
            "Unstar": "取消星标",
        },
        "stars": {
            "Unstar": "取消星标",
        },
        "topics": {
            "Unstar": "取消星标",
        },
        "projects": {
            "Unstar": "取消星标",
            "Open": "打开",
        },
        "notifications": {
            "Query": "查询",
            "Create new filter": "创建新筛选器",
        },
        "search": {
            "Query": "查询",
            "open": "未关闭",
            "open/closed": "未关闭/已关闭",
        },
        "repository/issues": {
            "Item": "项目",
            "Draft": "草稿",
        },
        "repository/pulls": {
            "Draft": "草稿",
        },
        "repository/pull": {
            "Open menu": "打开菜单",
            "Draft": "草稿",
        },
        "repository-public": {
            "Draft": "草稿",
        },
        "repository/pull_issue_public": {
            "Draft": "草稿",
        },
        "repository/releases": {
            "Draft": "草稿",
        },
        "repository/transfer": {
            "Draft": "草稿",
        },
        "issues": {
            "Draft": "草稿",
        },
        "skills": {
            "GitHub Skills": "GitHub 技能课程",
            "Introduction to secret scanning": "机密扫描简介",
        },
        "codespaces": {
            "Templates": "模板",
        },
        "settings/billing": {
            "here": "此处",
        },
        "settings/apps": {
            "Registry package": "注册表软件包",
            "Exemption request secret scanning": "机密扫描豁免请求",
        },
        "settings/personal-access-tokens": {
            "Upload packages to GitHub Package Registry": "将包上传到 GitHub Packages 注册表",
            "Download packages from GitHub Package Registry": "从 GitHub Packages 注册表下载包",
            "Delete packages from GitHub Package Registry": "从 GitHub Packages 注册表删除包",
        },
        "orgs/settings/secrets": {
            "Private registry secrets": "私有注册表机密",
        },
        "homepage": {
            "Learn about GitHub Secret Protection": "了解 GitHub 机密保护功能",
            "8.3M secret leaks stopped": "已阻止 830 万次机密泄露",
        },
        "repository/security": {
            "Secret detected": "已检测到机密",
            "Possibly active secret": "可能仍有效的机密",
            "Enabled": "已启用",
        },
        "repository/milestones": {
            "open": "未关闭",
            "closed": "已关闭",
            "There are no open issues in this milestone": "此里程碑没有未关闭的议题",
            "issues closed": "已关闭议题",
        },
        "repository/settings/hooks": {
            "Active": "已启用",
        },
        "gist": {
            "Copy to clipboard": "复制到剪贴板",
        },
        "settings/accessibility": {
            "Enabled": "已启用",
        },
        "settings/security": {
            "Enabled": "已启用",
        },
        "orgs/teams": {
            "Enabled": "已启用",
        },
        "orgs/settings/sandboxes": {
            "Enabled": "已启用",
        },
        "orgs/settings/dependabot_rules": {
            "Enabled": "已启用",
        },
        "mcp": {
            "MCP Registry": "MCP 注册表",
            "Search MCP registry": "搜索 MCP 注册表",
        },
        "copilot": {
            "Automations": "自动化",
            "Customize": "自定义",
            "Sessions": "会话",
            "Start a new session and it will appear here.": "开始新会话后，它会显示在这里。",
            "View all sessions": "查看所有会话",
            "Feedback": "反馈",
            "Collapse sidebar": "折叠侧边栏",
            "Ask anything. Type @ to attach references": "有问题尽管问。输入 @ 可附加参考内容。",
            "Interactive": "交互模式",
            "Copilot Fusion": "Copilot Fusion",
            "Chat (Personal)": "聊天（个人）",
            "Cloud": "云端",
            "Get started with agents": "开始使用智能体",
            "Fix a bug": "修复缺陷",
            "Get help diagnosing and fixing an error.": "帮助诊断并修复错误。",
            "Create a plan": "制定计划",
            "Plan before making changes to the codebase.": "在修改代码库之前先制定计划。",
            "Improve docs": "改进文档",
            "Make a project easier to understand and use.": "让项目更易于理解和使用。",
            "GitHub Copilot is AI. Check for mistakes.": "GitHub Copilot 是 AI，请检查可能出错的地方。",
            "Open menu": "打开菜单",
            "Open": "进行中",
            "Closed": "已关闭",
            "No open tasks yet. Start a new task to see it here.": "还没有进行中的任务。开始新任务后即可在这里查看。",
            "Create a custom agent": "创建自定义智能体",
        },
    };

    Object.entries(pageOverrides2).forEach(([pageKey, entries]) => {
        const staticDict = zh[pageKey]?.static;
        if (staticDict) Object.assign(staticDict, entries);
    });

    // 第三批：Copilot 二级菜单、悬浮提示、主页 Copilot 组件
    const pageOverrides3 = {
        "copilot": {
            "Mode": "模式",
            "Step-by-step collaboration": "逐步协作",
            "Plan": "规划",
            "Plan first, execute when ready": "先规划，准备好后执行",
            "Autopilot": "自动执行",
            "End-to-end execution without interruption": "端到端连续执行，不中断",
            "Tool permissions": "工具权限",
            "Assisted": "辅助",
            "Environment": "环境",
            "Remote": "远程",
            "Actions": "Actions",
            "Upgrade to use Actions": "升级后可使用 Actions",
            "to use Actions": "后可使用 Actions",
            "Start a session": "开始会话",
            "Search repositories...": "搜索仓库…",
            "Ask anything across repositories": "跨仓库提问",
            "Chat": "聊天",
            "Work in a repository": "在仓库中工作",
            "Filter views": "筛选视图",
            "Environment: Cloud": "环境：云端",
            "Environment: Remote": "环境：远程",
            "Environment: Actions": "环境：Actions",
            "Search sessions": "搜索会话",
            "New session": "新建会话",
            "Start a new session": "开始新会话",
            "Session options": "会话选项",
            "More options": "更多选项",
            "NEW": "新",
            "Build a drum machine": "制作鼓机",
            "Create and play beats in your browser": "在浏览器中创作并演奏节拍",
            "Play pong": "玩 Pong",
            "Play a classic Pong game in your browser": "在浏览器中玩经典 Pong 游戏",
            "Get help diagnosing and fixing an error": "帮助诊断并修复错误",
            "Compute": "计算额度",
            "Included compute is shared by eligible GitHub-hosted runners and Sandbox, and resets monthly.": "包含的计算额度由符合条件的 GitHub 托管运行器和 Sandbox 共享，每月重置。",
            "Edit budget": "编辑预算",
            "Learn more about Compute": "了解关于计算额度的更多信息",
            "used / $12.00 included": "已使用 / 包含 $12.00",
            "used": "已使用",
            "included": "包含",
        },
        "page-dashboard": {
            "Ask anything. Type @ to attach references": "有问题尽管问。输入 @ 可附加参考内容。",
            "Interactive": "交互模式",
            "Chat (Personal)": "聊天（个人）",
            "Cloud": "云端",
            "Copilot Fusion": "Copilot Fusion",
            "Get started with agents": "开始使用智能体",
            "Fix a bug": "修复缺陷",
            "Get help diagnosing and fixing an error.": "帮助诊断并修复错误。",
            "Get help diagnosing and fixing an error": "帮助诊断并修复错误",
            "Create a plan": "制定计划",
            "Plan before making changes to the codebase.": "在修改代码库之前先制定计划。",
            "Improve docs": "改进文档",
            "Make a project easier to understand and use.": "让项目更易于理解和使用。",
            "GitHub Copilot is AI. Check for mistakes.": "GitHub Copilot 是 AI，请检查可能出错的地方。",
            "Build a drum machine": "制作鼓机",
            "Create and play beats in your browser": "在浏览器中创作并演奏节拍",
            "Play pong": "玩 Pong",
            "Play a classic Pong game in your browser": "在浏览器中玩经典 Pong 游戏",
            "Compute": "计算额度",
            "Included compute is shared by eligible GitHub-hosted runners and Sandbox, and resets monthly.": "包含的计算额度由符合条件的 GitHub 托管运行器和 Sandbox 共享，每月重置。",
            "Edit budget": "编辑预算",
            "Learn more about Compute": "了解关于计算额度的更多信息",
            "used / $12.00 included": "已使用 / 包含 $12.00",
            "used": "已使用",
            "included": "包含",
            "Mode": "模式",
            "Step-by-step collaboration": "逐步协作",
            "Plan": "规划",
            "Plan first, execute when ready": "先规划，准备好后执行",
            "Autopilot": "自动执行",
            "End-to-end execution without interruption": "端到端连续执行，不中断",
            "Tool permissions": "工具权限",
            "Assisted": "辅助",
            "Environment": "环境",
            "Remote": "远程",
            "Actions": "Actions",
            "Upgrade to use Actions": "升级后可使用 Actions",
            "to use Actions": "后可使用 Actions",
            "Environment: Cloud": "环境：云端",
            "Environment: Remote": "环境：远程",
            "Environment: Actions": "环境：Actions",
            "NEW": "新",
        },
        "settings/billing": {
            "Compute": "计算额度",
            "Included compute is shared by eligible GitHub-hosted runners and Sandbox, and resets monthly.": "包含的计算额度由符合条件的 GitHub 托管运行器和 Sandbox 共享，每月重置。",
            "Edit budget": "编辑预算",
            "Learn more about Compute": "了解关于计算额度的更多信息",
            "used / $12.00 included": "已使用 / 包含 $12.00",
            "used": "已使用",
            "included": "包含",
        },
    };

    Object.entries(pageOverrides3).forEach(([pageKey, entries]) => {
        const staticDict = zh[pageKey]?.static;
        if (staticDict) Object.assign(staticDict, entries);
    });

    // 第四批：Issue 页面、通知 Inbox、Copilot 二级菜单
    if (publicStatic) {
        Object.assign(publicStatic, {
            "No results matched your search": "未找到匹配的搜索结果",
            "No results matched your search.": "未找到匹配的搜索结果。",
            "Try a different search query.": "请尝试其他搜索词。",
            "Assignees": "负责人",
            "Assignee": "负责人",
            "No assignees": "无负责人",
            "Filter assignees": "筛选负责人",
            "Clear assignees": "清除负责人",
            "Filter by assignees": "按负责人筛选",
            "Edit Assignees": "编辑负责人",
            "Select assignees": "选择负责人",
            "Filter by or edit assignees": "按负责人筛选或编辑负责人",
            "Multiple assignees": "多个负责人",
            "Multiple pull request assignees": "多个拉取请求负责人",
            "Multiple issue assignees": "多个议题负责人",
            "Assignees column options": "负责人栏目选项",
            "Group assignees": "指派给团队",
            "contributing guidelines": "贡献指南",
            "Contributing guidelines": "贡献指南",
            "before opening an issue.": "，在提交议题之前。",
            "ProTip!": "小贴士：",
            "Find all open issues with in progress development work with linked:pr.": "使用 linked:pr 查找所有有进行中开发工作的未关闭议题。",
            "👋 Want to contribute to": "👋 想为",
            "Make a project easier to understand and use": "让项目更易于理解和使用",
        });
    }

    const pageOverrides4 = {
        "repository/pull_issue_public": {
            "contributing guidelines": "贡献指南",
            "Contributing guidelines": "贡献指南",
            "Assignees": "负责人",
            "Assignee": "负责人",
            "No assignees": "无负责人",
            "Filter assignees": "筛选负责人",
            "Clear assignees": "清除负责人",
            "Group assignees": "指派给团队",
            "No results matched your search.": "未找到匹配的搜索结果。",
            "Try a different search query.": "请尝试其他搜索词。",
            "ProTip!": "小贴士：",
        },
        "repository/issues": {
            "👋 Want to contribute to": "👋 想为",
            "?": " 做贡献吗？",
            "If you have a bug or an idea, read the": "如果您发现错误或有任何想法，请在提交议题之前阅读",
            "contributing guidelines": "贡献指南",
            "Contributing guidelines": "贡献指南",
            "before opening an issue.": "。",
            "Assignees": "负责人",
            "Assignee": "负责人",
            "Group assignees": "指派给团队",
            "Filter by assignees": "按负责人筛选",
            "No assignees": "无负责人",
            "Edit Assignees": "编辑负责人",
            "Select assignees": "选择负责人",
            "No results matched your search.": "未找到匹配的搜索结果。",
            "Try a different search query.": "请尝试其他搜索词。",
            "ProTip!": "小贴士：",
            "Find all open issues with in progress development work with linked:pr.": "使用 linked:pr 查找所有有进行中开发工作的未关闭议题。",
            "Discussions do not have assignees": "讨论没有负责人",
            "Changing the repository may remove Milestone, Labels, Type, and Assignees from the duplicate issue.": "更改仓库可能会从重复议题中移除里程碑、标签、类型和负责人。",
            "Assignees, labels and milestones will be transferred if they are present in the target repository.": "如果目标仓库中存在负责人、标签和里程碑，它们将被转移。",
        },
        "repository/discussions": {
            "contributing guidelines": "贡献指南",
            "Contributing guidelines": "贡献指南",
        },
        "repository/compare": {
            "Assignees": "负责人",
            "Clear assignees": "清除负责人",
            "Contributing guidelines": "贡献指南",
            "contributing guidelines": "贡献指南",
        },
        "repository/security": {
            "Assignees": "负责人",
            "Filter assignees": "筛选负责人",
            "No results matched your search.": "未找到匹配的搜索结果。",
            "ProTip!": "小贴士：",
        },
        "projects": {
            "Assignees": "负责人",
            "Assignees column options": "负责人栏目选项",
        },
        "page-profile/projects": {
            "Assignees": "负责人",
        },
        "settings/billing": {
            "Multiple pull request assignees": "多个拉取请求负责人",
            "Multiple issue assignees": "多个议题负责人",
        },
        "repository/transfer": {
            "Multiple assignees": "多个负责人",
        },
        "features": {
            "Multiple assignees": "多位负责人",
        },
        "page-profile/packages": {
            "No results matched your search.": "未找到匹配的搜索结果。",
        },
        "repository/actions": {
            "No results matched your search.": "未找到匹配的搜索结果。",
            "or try a different search query.": "或尝试其他搜索词。",
        },
        "notifications/subscriptions": {
            "No results matched your search.": "未找到匹配的搜索结果。",
        },
        "issues": {
            "No results matched your search.": "未找到匹配的搜索结果。",
            "ProTip!": "小贴士：",
            "Assignees": "负责人",
            "Assignee": "负责人",
            "No assignees": "无负责人",
            "Filter by or edit assignees": "按负责人筛选或编辑负责人",
        },
        "pulls": {
            "Try a different search query.": "请尝试其他搜索词。",
        },
        "page-profile/repositories": {
            "Try a different search query": "请尝试其他搜索词",
        },
        "repository/deployments": {
            "Try a different search query": "请尝试其他搜索词",
        },
        "settings/security-log": {
            "ProTip!": "小贴士：",
        },
        "repository": {
            "ProTip!": "小贴士：",
        },
        "repository/pull": {
            "ProTip!": "小贴士：",
            "Assignees": "负责人",
        },
        "repository/network/dependencies": {
            "ProTip!": "小贴士：",
        },
        "notifications": {
            "ProTip!": "小贴士：",
            "All done here!": "大功告成！",
            "You're caught up on this filter.": "当前筛选下没有积压的通知了。",
            "Clear out the clutter.": "清理冗杂，告别杂乱。",
            "Get the most out of your new inbox by quickly and easily marking all of your previously read notifications as done.": "轻松将已读通知全部标为已完成，让全新收件箱发挥最大效用。",
            "Get the most out of your new inbox": "让全新收件箱发挥最大效用",
            "by quickly and easily": "轻松",
            "marking all of your previously read notifications as done.": "将已读通知全部标为已完成",
        },
        "repos": {
            "ProTip!": "小贴士：",
        },
        "search": {
            "ProTip!": "小贴士：",
            "Advanced": "高级",
            "Size": "大小",
            "Archived": "已归档",
            "Resource types": "资源类型",
            "Collapse sidebar": "折叠侧边栏",
            "AI resources": "AI 资源",
            "Skill": "技能",
            "MCP Server": "MCP 服务器",
            "Plugin": "插件",
            "Assignee": "负责人",
        },
        "settings/apps": {
            "Issues and related comments, assignees, labels, and milestones.": "议题及相关评论、负责人、标签和里程碑。",
            "Pull requests and related comments, assignees, labels, milestones, and merges.": "拉取请求及相关评论、负责人、标签、里程碑和合并。",
        },
        "settings/personal-access-tokens": {
            "Issues and related comments, assignees, labels, and milestones.": "议题及相关评论、负责人、标签和里程碑。",
            "Pull requests and related comments, assignees, labels, milestones, and merges.": "拉取请求及相关评论、负责人、标签、里程碑和合并。",
        },
        "repository/settings/suggestions": {
            "An agent analyzes incoming issues and recommends labels, priority, assignees, and other metadata.": "智能体分析新建议题，并推荐标签、优先级、负责人等元数据。",
        },
        "repository-public": {
            "Filter by or edit assignees": "按负责人筛选或编辑负责人",
        },
        "copilot": {
            "Always ask": "始终询问",
            "Require approval for each request.": "每个请求都需要批准。",
            "Automatically approve tool requests that pass an LLM safety check. Ask otherwise.": "自动批准通过 LLM 安全检查的工具请求，否则询问。",
            "Allow all": "全部允许",
            "Auto-approve all tool, path, and URL requests.": "自动批准所有工具、路径和 URL 请求。",
            "No Mission Control environments available": "没有可用的 Mission Control 环境",
            "Filter spaces by name or owner": "按名称或所有者筛选空间",
            "Find a space": "查找空间",
            "No space": "无空间",
            "No matching spaces": "没有匹配的空间",
            "Space:": "空间：",
            "Space: No space": "空间：无空间",
            "Make a project easier to understand and use": "让项目更易于理解和使用",
        },
        "page-dashboard": {
            "Always ask": "始终询问",
            "Require approval for each request.": "每个请求都需要批准。",
            "Automatically approve tool requests that pass an LLM safety check. Ask otherwise.": "自动批准通过 LLM 安全检查的工具请求，否则询问。",
            "Allow all": "全部允许",
            "Auto-approve all tool, path, and URL requests.": "自动批准所有工具、路径和 URL 请求。",
            "No Mission Control environments available": "没有可用的 Mission Control 环境",
            "Filter spaces by name or owner": "按名称或所有者筛选空间",
            "Find a space": "查找空间",
            "No space": "无空间",
            "No matching spaces": "没有匹配的空间",
            "Space:": "空间：",
            "Space: No space": "空间：无空间",
            "Make a project easier to understand and use": "让项目更易于理解和使用",
        },
    };

    Object.entries(pageOverrides4).forEach(([pageKey, entries]) => {
        const staticDict = zh[pageKey]?.static;
        if (staticDict) Object.assign(staticDict, entries);
    });

    // “👋 Want to contribute to owner/repo?”整句若在同一个文本节点，用正则补全
    const issuesDict = zh["repository/issues"];
    if (issuesDict) {
        if (!Array.isArray(issuesDict.regexp)) issuesDict.regexp = [];
        issuesDict.regexp.unshift([/👋 Want to contribute to (.+)\?/, "👋 想为 $1 做贡献吗？"]);
    }

    // 动态金额：“used / $12.00 included”
    ["copilot", "page-dashboard", "settings/billing"].forEach(pageKey => {
        const pageDict = zh[pageKey];
        if (!pageDict) return;
        if (!Array.isArray(pageDict.regexp)) pageDict.regexp = [];
        pageDict.regexp.unshift([/used \/ \$([\d.,]+) included/, "已使用 / 包含 $1"]);
    });

    // 旧版仪表盘右上角菜单：Try the new dashboard
    const dashboardStatic = zh["page-dashboard"]?.static;
    if (dashboardStatic) {
        dashboardStatic["Try the new dashboard"] = "体验新版仪表盘";
    }

    // 命令面板小贴士：原文被拆成两个文本节点，
    // “Type”单独译出后，这里补后半句
    if (publicStatic) {
        publicStatic["Type"] = "输入";
        publicStatic["@ to search organizations, repositories, and users"] =
            "@ 可搜索组织、仓库和用户";
    }

    // 议题 / 拉取请求页面：状态 Open 改成“未关闭”，与“已关闭”对应
    [
        "issues",
        "pulls",
        "repository/issues",
        "repository/pulls",
        "repository/pull",
    ].forEach(pageKey => {
        const staticDict = zh[pageKey]?.static;
        if (staticDict) {
            staticDict["Open"] = "未关闭";
        }
    });
})();