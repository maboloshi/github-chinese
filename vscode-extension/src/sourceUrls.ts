// 词库与主脚本来源解析（不依赖 vscode，便于单测）

export const DEFAULT_LOCALS_URL = 'https://mirror.nju.edu.cn/github-chinese/locals.js';
export const DEFAULT_MAIN_URL = 'https://mirror.nju.edu.cn/github-chinese/main.user.js';

export interface SourceUrls {
    locals: string;
    main: string;
}

/**
 * 解析词库与主脚本地址，优先级：环境变量 > 用户设置 > 默认镜像。
 *
 * @param readSetting 读取用户设置（传入设置名，返回已配置的值）
 * @param env 环境变量表（README 中用 GITHUB_CHINESE_LOCALS_URL / GITHUB_CHINESE_MAIN_URL 指向回环服务）
 */
export function resolveSourceUrls(
    readSetting: (setting: string) => string | undefined,
    env: Record<string, string | undefined>,
): SourceUrls {
    const pick = (setting: string, envName: string, fallback: string): string => {
        const fromEnv = env[envName]?.trim();
        if (fromEnv) {
            return fromEnv;
        }
        return readSetting(setting)?.trim() || fallback;
    };
    return {
        locals: pick('localsUrl', 'GITHUB_CHINESE_LOCALS_URL', DEFAULT_LOCALS_URL),
        main: pick('mainUrl', 'GITHUB_CHINESE_MAIN_URL', DEFAULT_MAIN_URL),
    };
}
