import { db } from '../db';

/** 记忆模块：以 key-value 形式存储用户的个人信息与偏好。 */

export function setFact(key: string, value: string): void {
  db.prepare(
    `INSERT INTO facts(key, value, updated_at) VALUES(?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(key, value, new Date().toISOString());
}

export function getFact(key: string): string | null {
  const row = db.prepare('SELECT value FROM facts WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

export function deleteFact(key: string): boolean {
  const info = db.prepare('DELETE FROM facts WHERE key = ?').run(key);
  return info.changes > 0;
}

export function allFacts(): Array<{ key: string; value: string }> {
  return db.prepare('SELECT key, value FROM facts ORDER BY key').all() as Array<{
    key: string;
    value: string;
  }>;
}

/** 把所有已知信息拼成一段文本，注入系统提示，让助手"记得"你。 */
export function factsAsText(): string {
  const facts = allFacts().filter((f) => !f.key.startsWith('__'));
  if (!facts.length) return '（暂无已记录的个人信息）';
  return facts.map((f) => `- ${f.key}：${f.value}`).join('\n');
}
