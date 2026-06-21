import { db } from '../db';

/** 任务模块：一次性提醒（once）或周期性提醒（recurring，cron 表达式）。 */

export interface Task {
  id: number;
  title: string;
  note: string;
  type: 'once' | 'recurring';
  schedule: string;
  next_run: string | null;
  chat_id: string;
  status: 'active' | 'done';
  created_at: string;
}

export interface CreateTaskInput {
  title: string;
  note?: string;
  type: 'once' | 'recurring';
  schedule: string; // once: ISO 时间；recurring: cron 表达式
  chatId: string;
}

export function createTask(input: CreateTaskInput): Task {
  const nextRun = input.type === 'once' ? input.schedule : null;
  const info = db
    .prepare(
      `INSERT INTO tasks(title, note, type, schedule, next_run, chat_id, status, created_at)
       VALUES(?, ?, ?, ?, ?, ?, 'active', ?)`,
    )
    .run(
      input.title,
      input.note ?? '',
      input.type,
      input.schedule,
      nextRun,
      input.chatId,
      new Date().toISOString(),
    );
  return getTask(Number(info.lastInsertRowid))!;
}

export function getTask(id: number): Task | undefined {
  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Task | undefined;
}

export function listActiveTasks(chatId?: string): Task[] {
  if (chatId) {
    return db
      .prepare("SELECT * FROM tasks WHERE status = 'active' AND chat_id = ? ORDER BY id")
      .all(chatId) as unknown as Task[];
  }
  return db.prepare("SELECT * FROM tasks WHERE status = 'active' ORDER BY id").all() as unknown as Task[];
}

export function completeTask(id: number): boolean {
  const info = db.prepare("UPDATE tasks SET status = 'done' WHERE id = ?").run(id);
  return info.changes > 0;
}

export function deleteTask(id: number): boolean {
  const info = db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  return info.changes > 0;
}

/** 取出所有到期的一次性任务（next_run <= now 且仍 active）。 */
export function dueOnceTasks(nowIso: string): Task[] {
  return db
    .prepare(
      "SELECT * FROM tasks WHERE type = 'once' AND status = 'active' AND next_run IS NOT NULL AND next_run <= ?",
    )
    .all(nowIso) as unknown as Task[];
}

/** 取出所有周期性任务，供调度器注册 cron 作业。 */
export function activeRecurringTasks(): Task[] {
  return db
    .prepare("SELECT * FROM tasks WHERE type = 'recurring' AND status = 'active' ORDER BY id")
    .all() as unknown as Task[];
}
