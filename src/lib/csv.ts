// 讀取貼上的表格文字（CSV／TSV，支援引號與全形逗號），移植自草野球的匯入功能
export function csvRows(text: string): string[][] {
  const tab = text.includes('\t');
  const dl = tab ? '\t' : ',';
  let src = text.replace(/\r\n?/g, '\n');
  if (!tab) src = src.replace(/，/g, ',');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === dl) {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell);
  rows.push(row);
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}

// 「2027-04-12 14:00」「2027/4/12 14:00」「2027年4月12日 14:00」
export function parseWhen(raw: string): Date | null {
  const s = raw.replace(/[年月]/g, '/').replace(/日/g, ' ').replace(/：/g, ':').replace('T', ' ').trim();
  const m = s.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 12), Number(m[5] ?? 0));
  return Number.isNaN(d.getTime()) || d.getMonth() !== Number(m[2]) - 1 ? null : d;
}

export const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();
