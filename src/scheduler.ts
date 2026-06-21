import cron from 'node-cron';
import {
  dueOnceTasks,
  activeRecurringTasks,
  completeTask,
  type Task,
} from './tools/tasks';

type Sender = (chatId: string, text: string) => Promise<void>;

let sender: Sender | null = null;
const registered = new Set<number>(); // 已注册 cron 的周期任务 id，避免重复

function reminderText(t: Task): string {
  return `⏰ 提醒：${t.title}${t.note ? `\n备注：${t.note}` : ''}`;
}

/** 为单个周期任务注册 cron 作业。 */
export function scheduleRecurringTask(t: Task): void {
  if (registered.has(t.id)) return;
  if (!cron.validate(t.schedule)) {
    console.error(`[调度] 任务 #${t.id} 的 cron 表达式无效：${t.schedule}`);
    return;
  }
  cron.schedule(t.schedule, () => {
    if (sender) sender(t.chat_id, reminderText(t)).catch((e) => console.error('[调度] 发送失败', e));
  });
  registered.add(t.id);
  console.log(`[调度] 已注册周期提醒 #${t.id} (${t.schedule})`);
}

/**
 * 启动调度器：
 * 1) 注册所有已存在的周期任务；
 * 2) 每 30 秒轮询一次到期的一次性任务并发送。
 */
export function startScheduler(send: Sender): void {
  sender = send;

  for (const t of activeRecurringTasks()) scheduleRecurringTask(t);

  setInterval(() => {
    const now = new Date().toISOString();
    for (const t of dueOnceTasks(now)) {
      send(t.chat_id, reminderText(t))
        .then(() => completeTask(t.id))
        .catch((e) => console.error('[调度] 一次性提醒发送失败', e));
    }
  }, 30_000);

  console.log('[调度] 调度器已启动（周期任务 + 30s 一次性轮询）');
}
