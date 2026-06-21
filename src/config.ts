import 'dotenv/config';

function read(name: string, fallback = ''): string {
  return process.env[name]?.trim() || fallback;
}

export const config = {
  feishu: {
    appId: read('FEISHU_APP_ID'),
    appSecret: read('FEISHU_APP_SECRET'),
  },
  deepseek: {
    apiKey: read('DEEPSEEK_API_KEY'),
    baseURL: read('DEEPSEEK_BASE_URL', 'https://api.deepseek.com'),
    model: read('DEEPSEEK_MODEL', 'deepseek-chat'),
  },
  ownerName: read('OWNER_NAME', '你'),
  dbPath: read('DB_PATH', './data/assistant.db'),
};

/** 启动前检查必填配置，缺失则直接退出并提示。 */
export function assertConfig(): void {
  const missing: string[] = [];
  if (!config.feishu.appId) missing.push('FEISHU_APP_ID');
  if (!config.feishu.appSecret) missing.push('FEISHU_APP_SECRET');
  if (!config.deepseek.apiKey) missing.push('DEEPSEEK_API_KEY');
  if (missing.length) {
    console.error(`[配置错误] 缺少环境变量：${missing.join(', ')}`);
    console.error('请复制 .env.example 为 .env 并填写后重试。');
    process.exit(1);
  }
}
