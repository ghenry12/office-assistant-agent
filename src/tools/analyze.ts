import { readFileSync, existsSync } from 'node:fs';
import { extname, resolve } from 'node:path';

/**
 * 数据分析模块：读取本地 CSV / JSON 表格，返回结构 + 基础统计 + 样本，
 * 交给大模型据此回答你的分析问题。
 */

type Row = Record<string, unknown>;

function parseCSV(text: string): Row[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n').filter((l) => l.length > 0);
  if (lines.length === 0) return [];
  const headers = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    const row: Row = {};
    headers.forEach((h, i) => (row[h] = cells[i] ?? ''));
    return row;
  });
}

/** 支持双引号包裹与转义逗号的简易 CSV 行解析。 */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQuotes = false;
      } else cur += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function asNumber(v: unknown): number | null {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v))) return Number(v);
  return null;
}

/** 读取文件并生成一段供大模型阅读的数据画像文本。 */
export function profileDataFile(filePath: string): string {
  const abs = resolve(filePath);
  if (!existsSync(abs)) return `错误：找不到文件 ${abs}`;

  const ext = extname(abs).toLowerCase();
  let rows: Row[];
  try {
    const text = readFileSync(abs, 'utf8');
    if (ext === '.json') {
      const data = JSON.parse(text);
      rows = Array.isArray(data) ? data : [data];
    } else if (ext === '.csv') {
      rows = parseCSV(text);
    } else {
      return `错误：暂仅支持 .csv 与 .json 文件，收到 ${ext}`;
    }
  } catch (e) {
    return `错误：读取/解析文件失败 - ${(e as Error).message}`;
  }

  if (rows.length === 0) return '文件为空，无数据可分析。';

  const columns = Object.keys(rows[0]);
  const lines: string[] = [];
  lines.push(`文件：${abs}`);
  lines.push(`总行数：${rows.length}，列数：${columns.length}`);
  lines.push('');
  lines.push('各列概况：');

  for (const col of columns) {
    const values = rows.map((r) => r[col]);
    const nums = values.map(asNumber).filter((n): n is number => n !== null);
    const nonEmpty = values.filter((v) => v !== '' && v != null).length;
    if (nums.length > 0 && nums.length >= nonEmpty * 0.8) {
      // 数值列
      const sum = nums.reduce((a, b) => a + b, 0);
      const mean = sum / nums.length;
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      lines.push(
        `- ${col}（数值）：count=${nums.length} sum=${round(sum)} mean=${round(mean)} min=${round(min)} max=${round(max)}`,
      );
    } else {
      // 文本/分类列
      const distinct = new Set(values.map((v) => String(v)));
      const sample = [...distinct].slice(0, 5).join(' / ');
      lines.push(`- ${col}（分类/文本）：非空=${nonEmpty} 去重值=${distinct.size} 示例=[${sample}]`);
    }
  }

  lines.push('');
  lines.push('前 5 行样本：');
  lines.push(JSON.stringify(rows.slice(0, 5), null, 2));

  return lines.join('\n');
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
