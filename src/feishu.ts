import * as Lark from '@larksuiteoapi/node-sdk';
import { config } from './config';

const client = new Lark.Client({
  appId: config.feishu.appId,
  appSecret: config.feishu.appSecret,
});

/** 主动给某个飞书会话发送文本消息（用于回复与定时提醒）。 */
export async function sendText(chatId: string, text: string): Promise<void> {
  await client.im.message.create({
    params: { receive_id_type: 'chat_id' },
    data: {
      receive_id: chatId,
      msg_type: 'text',
      content: JSON.stringify({ text }),
    },
  });
}

type MessageHandler = (userId: string, chatId: string, text: string) => Promise<string>;

const seen = new Set<string>(); // 去重：飞书可能重复投递同一事件

/** 从飞书消息事件中提取纯文本（兼容富文本里的 text 字段与 @ 占位符）。 */
function extractText(content: string): string {
  try {
    const parsed = JSON.parse(content);
    const raw = typeof parsed.text === 'string' ? parsed.text : '';
    return raw.replace(/@_user_\d+/g, '').trim();
  } catch {
    return '';
  }
}

/** 启动飞书长连接，收到用户消息时调用 handler 并把结果回发。 */
export function startBot(handler: MessageHandler): void {
  const eventDispatcher = new Lark.EventDispatcher({}).register({
    'im.message.receive_v1': async (data) => {
      const messageId = data.message.message_id;
      if (seen.has(messageId)) return;
      seen.add(messageId);
      if (seen.size > 1000) seen.clear();

      const chatId = data.message.chat_id;
      const userId = data.sender?.sender_id?.open_id ?? chatId;
      const text = extractText(data.message.content);
      if (!text) return;

      console.log(`[飞书] 收到消息 <${userId}>：${text}`);
      try {
        const reply = await handler(userId, chatId, text);
        if (reply) await sendText(chatId, reply);
      } catch (e) {
        console.error('[飞书] 处理消息出错', e);
        await sendText(chatId, `抱歉，处理出错了：${(e as Error).message}`).catch(() => {});
      }
    },
  });

  const wsClient = new Lark.WSClient({
    appId: config.feishu.appId,
    appSecret: config.feishu.appSecret,
    loggerLevel: Lark.LoggerLevel.info,
  });
  wsClient.start({ eventDispatcher });
  console.log('[飞书] 长连接已启动，等待消息……');
}
