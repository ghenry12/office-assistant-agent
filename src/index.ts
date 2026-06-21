import { assertConfig } from './config';
import './db'; // 初始化数据库与表
import { startBot, sendText } from './feishu';
import { startScheduler } from './scheduler';
import { runAgent } from './agent';

function main(): void {
  assertConfig();

  // 1) 启动定时调度器（一次性 + 周期提醒），用飞书发送
  startScheduler(sendText);

  // 2) 启动飞书长连接，收到消息交给 Agent 处理
  startBot((userId, chatId, text) => runAgent(userId, chatId, text));

  console.log('✅ 办公助手已启动。给飞书机器人发条消息试试吧。');
}

main();
