import type { ChatCompletionTool } from 'openai/resources/chat/completions';
import { setFact, getFact, deleteFact } from './memory';
import {
  createTask,
  listActiveTasks,
  completeTask,
  deleteTask,
  type Task,
} from './tasks';
import { profileDataFile } from './analyze';
import { scheduleRecurringTask } from '../scheduler';

export interface ToolContext {
  chatId: string;
  userId: string;
}

/** 暴露给大模型的工具清单（OpenAI / DeepSeek function calling 格式）。 */
export const toolSchemas: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'remember',
      description: '记住用户的个人信息或偏好（如姓名、职位、汇报对象、口味、常用项目等），以便日后调用。',
      parameters: {
        type: 'object',
        properties: {
          key: { type: 'string', description: '信息的名称，如「职位」「生日」「常驻城市」' },
          value: { type: 'string', description: '信息的内容' },
        },
        required: ['key', 'value'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'recall',
      description: '按名称查询此前记住的某条个人信息。',
      parameters: {
        type: 'object',
        properties: { key: { type: 'string', description: '要查询的信息名称' } },
        required: ['key'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'forget',
      description: '删除某条已记录的个人信息。',
      parameters: {
        type: 'object',
        properties: { key: { type: 'string', description: '要删除的信息名称' } },
        required: ['key'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_reminder',
      description:
        '创建一个提醒任务。一次性提醒请填 datetime（ISO 8601，本地时区）；周期性提醒请填 cron（5 字段标准 cron，如每天 9 点为 "0 9 * * *"）。两者填其一。',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: '提醒内容，如「提交周报」' },
          datetime: {
            type: 'string',
            description: '一次性提醒的触发时间，ISO 8601 格式，如 2026-06-21T09:00:00',
          },
          cron: {
            type: 'string',
            description: '周期性提醒的 cron 表达式（5 字段），如每周一上午 9 点 "0 9 * * 1"',
          },
          note: { type: 'string', description: '备注（可选）' },
        },
        required: ['title'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_reminders',
      description: '列出当前所有未完成的提醒任务。',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'complete_reminder',
      description: '把某个提醒任务标记为已完成（不再提醒）。',
      parameters: {
        type: 'object',
        properties: { id: { type: 'number', description: '任务 id' } },
        required: ['id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_reminder',
      description: '彻底删除某个提醒任务。',
      parameters: {
        type: 'object',
        properties: { id: { type: 'number', description: '任务 id' } },
        required: ['id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'analyze_file',
      description:
        '读取本地 CSV 或 JSON 数据文件，返回数据结构、各列统计与样本，供你据此分析并回答用户的问题。',
      parameters: {
        type: 'object',
        properties: {
          file_path: { type: 'string', description: '本地文件路径，如 ./data/sales.csv' },
        },
        required: ['file_path'],
      },
    },
  },
];

function fmtTask(t: Task): string {
  const when = t.type === 'once' ? `一次性 @ ${t.next_run}` : `周期 cron(${t.schedule})`;
  return `#${t.id} ${t.title}｜${when}${t.note ? `｜备注:${t.note}` : ''}`;
}

/** 工具调度：根据名称执行对应工具，返回给大模型阅读的文本结果。 */
export async function dispatchTool(
  name: string,
  args: Record<string, any>,
  ctx: ToolContext,
): Promise<string> {
  switch (name) {
    case 'remember':
      setFact(args.key, args.value);
      return `已记住：${args.key} = ${args.value}`;

    case 'recall': {
      const v = getFact(args.key);
      return v === null ? `没有记录「${args.key}」` : `${args.key} = ${v}`;
    }

    case 'forget':
      return deleteFact(args.key) ? `已删除「${args.key}」` : `没有记录「${args.key}」`;

    case 'create_reminder': {
      if (!args.cron && !args.datetime) {
        return '错误：必须提供 datetime（一次性）或 cron（周期性）之一。';
      }
      const task = createTask({
        title: args.title,
        note: args.note,
        type: args.cron ? 'recurring' : 'once',
        schedule: args.cron ?? new Date(args.datetime).toISOString(),
        chatId: ctx.chatId,
      });
      if (task.type === 'recurring') scheduleRecurringTask(task);
      return `已创建提醒 ${fmtTask(task)}`;
    }

    case 'list_reminders': {
      const tasks = listActiveTasks(ctx.chatId);
      if (!tasks.length) return '当前没有未完成的提醒。';
      return tasks.map(fmtTask).join('\n');
    }

    case 'complete_reminder':
      return completeTask(Number(args.id))
        ? `已完成任务 #${args.id}`
        : `找不到任务 #${args.id}`;

    case 'delete_reminder':
      return deleteTask(Number(args.id)) ? `已删除任务 #${args.id}` : `找不到任务 #${args.id}`;

    case 'analyze_file':
      return profileDataFile(args.file_path);

    default:
      return `未知工具：${name}`;
  }
}
