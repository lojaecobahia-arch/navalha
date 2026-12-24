const pad = (n: number) => String(n).padStart(2, '0');
/** Data local no formato AAAA-MM-DD. */
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
