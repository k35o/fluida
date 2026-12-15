const pad = (value: number) => String(value).padStart(2, '0');

/** ファイル名に使う、いまの日時（20261215-093000 の形） */
export function timestamp(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    '-',
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join('');
}
