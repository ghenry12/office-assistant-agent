import { DatabaseSync } from 'node:sqlite';
import { dirname } from 'node:path';
import { mkdirSync } from 'node:fs';
import { config } from './config';

mkdirSync(dirname(config.dbPath), { recursive: true });

export const db = new DatabaseSync(config.dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS facts (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    title      TEXT NOT NULL,
    note       TEXT DEFAULT '',
    type       TEXT NOT NULL,          -- 'once' | 'recurring'
    schedule   TEXT NOT NULL,          -- once: ISO 时间；recurring: cron 表达式
    next_run   TEXT,                   -- once 用：下次触发的 ISO 时间
    chat_id    TEXT NOT NULL,          -- 提醒发往的飞书会话
    status     TEXT NOT NULL DEFAULT 'active',  -- 'active' | 'done'
    created_at TEXT NOT NULL
  );
`);
