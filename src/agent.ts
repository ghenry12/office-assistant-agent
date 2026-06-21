import OpenAI from 'openai';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { config } from './config';
import { factsAsText } from './tools/memory';
import { toolSchemas, dispatchTool, type ToolContext } from './tools/index';

const client = new OpenAI({
  apiKey: config.deepseek.apiKey,
  baseURL: config.deepseek.baseURL,
});

const MAX_STEPS = 6; // 单轮对话内最多的工具调用循环次数
const MAX_HISTORY = 20; // 每个用户保留的最近消息条数

// 每个用户独立的对话历史（仅内存，重启清空）
const histories = new Map<string, ChatCompletionMessageParam[]>();

function systemPrompt(): ChatCompletionMessageParam {
  const now = new Date();
  return {
    role: 'system',
    content: [
      `你是${config.ownerName}的私人办公助手，通过飞书与其对话。回复简洁、务实、用中文。`,
      `当前时间：${now.toLocaleString('zh-CN')}（ISO: ${now.toISOString()}）。`,
      `计算提醒时间时以此为基准；一次性提醒用 datetime(ISO)，周期提醒用 5 字段 cron。`,
      '',
      '你掌握的用户个人信息：',
      factsAsText(),
      '',
      '可用能力：记忆个人信息(remember/recall/forget)、创建与管理定时提醒(create_reminder 等)、分析本地数据文件(analyze_file)。',
      '当用户透露了值得长期记住的信息时，主动调用 remember 保存。',
    ].join('\n'),
  };
}

/** 处理一条用户消息，返回助手的最终回复文本。 */
export async function runAgent(userId: string, chatId: string, userText: string): Promise<string> {
  const ctx: ToolContext = { userId, chatId };
  const history = histories.get(userId) ?? [];
  history.push({ role: 'user', content: userText });

  const messages: ChatCompletionMessageParam[] = [systemPrompt(), ...history];

  for (let step = 0; step < MAX_STEPS; step++) {
    const resp = await client.chat.completions.create({
      model: config.deepseek.model,
      messages,
      tools: toolSchemas,
    });

    const msg = resp.choices[0].message;
    messages.push(msg);
    history.push(msg);

    if (msg.tool_calls?.length) {
      for (const call of msg.tool_calls) {
        let result: string;
        try {
          const args = call.function.arguments ? JSON.parse(call.function.arguments) : {};
          result = await dispatchTool(call.function.name, args, ctx);
        } catch (e) {
          result = `工具执行出错：${(e as Error).message}`;
        }
        const toolMsg: ChatCompletionMessageParam = {
          role: 'tool',
          tool_call_id: call.id,
          content: result,
        };
        messages.push(toolMsg);
        history.push(toolMsg);
      }
      continue; // 把工具结果再交给模型，生成下一步
    }

    // 没有工具调用 => 最终回复
    trimHistory(userId, history);
    return msg.content ?? '（无回复）';
  }

  trimHistory(userId, history);
  return '处理步骤过多，已中止。请把需求拆细一点再试。';
}

function trimHistory(userId: string, history: ChatCompletionMessageParam[]): void {
  // 简单截断；为避免切断 tool_calls 与其结果的配对，从 user 消息处对齐
  let trimmed = history;
  if (history.length > MAX_HISTORY) {
    let start = history.length - MAX_HISTORY;
    while (start < history.length && history[start].role !== 'user') start++;
    trimmed = history.slice(start);
  }
  histories.set(userId, trimmed);
}
