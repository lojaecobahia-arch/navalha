export const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const addDays = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};
export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
export const isYmd = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const isHm = (s: unknown): s is string => typeof s === 'string' && /^\d{2}:\d{2}$/.test(s);
/** Aviso de agendamento novo (Meu perfil › Habilitar notificações). */
export const textoNovo = (cliente: string, servico: string, inicio: string) =>
  `${cliente} · ${servico} · ${inicio.slice(8, 10)}/${inicio.slice(5, 7)} às ${inicio.slice(11, 16)}`;
/** Data e hora local com segundos: YYYY-MM-DD HH:MM:SS */
export const agoraLocal = () => {
  const d = new Date();
  return `${ymd(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** Pix copia e cola (BR Code estático) com valor. */
export function brCodePix(chave: string, valor: number, nome: string, cidade: string, txid: string) {
  const sem = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase();
  const k = /^\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}$|^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(chave.trim()) ? chave.replace(/\D/g, '') : chave.trim();
  const f = (id: string, v: string) => id + String(v.length).padStart(2, '0') + v;
  const conta = f('00', 'br.gov.bcb.pix') + f('01', k);
  let p = f('00', '01') + f('26', conta) + f('52', '0000') + f('53', '986') + f('54', valor.toFixed(2)) + f('58', 'BR')
    + f('59', sem(nome).slice(0, 25) || 'BARBEARIA') + f('60', sem(cidade.split('/')[0]).slice(0, 15) || 'BRASIL')
    + f('62', f('05', txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***')) + '6304';
  let crc = 0xffff;
  for (const ch of Buffer.from(p, 'utf8')) {
    crc ^= ch << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return p + crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Soma meses sem pular de mês: 31/01 + 1 = 28/02. */
export const somaMes = (d: string, m: number) => {
  const [a, mm, dd] = d.split('-').map(Number);
  const alvo = new Date(a, mm - 1 + m, 1);
  const ult = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  return ymd(new Date(alvo.getFullYear(), alvo.getMonth(), Math.min(dd, ult)));
};
