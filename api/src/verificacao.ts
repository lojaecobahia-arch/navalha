import * as crypto from 'crypto';

// ───────── Código do aplicativo autenticador (TOTP, RFC 6238: SHA-1, 6 dígitos, 30 s) ─────────
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
/** 20 bytes sorteados, em base32. */
export const novoSegredo = () => {
  const bits = [...crypto.randomBytes(20)].map((b) => b.toString(2).padStart(8, '0')).join('');
  return bits.match(/.{5}/g)!.map((x) => B32[parseInt(x, 2)]).join('');
};
export function codigoTotp(segredo: string, passo: number) {
  const bits = [...segredo].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('');
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(passo));
  const h = crypto.createHmac('sha1', Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))).update(msg).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
/** Passo em que o código vale (tolera 30 s de relógio errado), ou null. Passos até `ultimo` já foram usados. */
export function conferirTotp(segredo: string, codigo: string, ultimo = 0) {
  const agora = Math.floor(Date.now() / 30_000);
  return [agora - 1, agora, agora + 1].find((p) => p > ultimo && codigoTotp(segredo, p) === codigo) ?? null;
}

// ───────── Passkey (WebAuthn, sem atestado do fabricante) ─────────
const b64 = (s: any) => Buffer.from(String(s ?? ''), 'base64url');
const sha256 = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest();

// shortcut: desafios em memória; com mais de um processo da API, guardar no banco.
const desafios = new Map<string, { valor: string; ate: number }>();
export function novoDesafio(chave: string) {
  for (const [k, d] of desafios) if (d.ate < Date.now()) desafios.delete(k);
  const valor = crypto.randomBytes(32).toString('base64url');
  desafios.set(chave, { valor, ate: Date.now() + 5 * 60_000 });
  return valor;
}

/** Confere o que vale para cadastro e uso: tipo, desafio (uma vez só), site e presença da pessoa. Devolve o site. */
function conferirBase(chave: string, tipo: string, clientData: Buffer, authData: Buffer) {
  const d = desafios.get(chave);
  desafios.delete(chave);
  const c = JSON.parse(clientData.toString('utf8'));
  const site = new URL(c.origin).hostname;
  if (!d || d.ate < Date.now() || c.challenge !== d.valor || c.type !== tipo) throw new Error('desafio');
  if (authData.length < 37 || !authData.subarray(0, 32).equals(sha256(site)) || !(authData[32] & 1)) throw new Error('site');
  return site;
}

/** Passkey nova: devolve o que guardar. Lança se algo não confere. */
export function conferirCadastro(chave: string, r: any) {
  const auth = b64(r?.authenticatorData), site = conferirBase(chave, 'webauthn.create', b64(r?.clientDataJSON), auth);
  const id = b64(r?.id), publica = b64(r?.publicKey);
  if (!id.length || auth.readUInt16BE(53) !== id.length || !auth.subarray(55, 55 + id.length).equals(id)) throw new Error('credencial');
  crypto.createPublicKey({ key: publica, format: 'der', type: 'spki' });
  return { id: id.toString('base64url'), publica: publica.toString('base64'), site, contador: auth.readUInt32BE(33) };
}

/** Uso da passkey no login: devolve o contador novo. Lança se a assinatura não confere. */
export function conferirPasskey(chave: string, r: any, p: { publica: string; site: string; contador: number }) {
  const cliente = b64(r?.clientDataJSON), auth = b64(r?.authenticatorData);
  if (conferirBase(chave, 'webauthn.get', cliente, auth) !== p.site) throw new Error('site');
  const key = crypto.createPublicKey({ key: Buffer.from(p.publica, 'base64'), format: 'der', type: 'spki' });
  if (!crypto.verify('sha256', Buffer.concat([auth, sha256(cliente)]), key, b64(r?.signature))) throw new Error('assinatura');
  const n = auth.readUInt32BE(33);
  if ((n || p.contador) && n <= p.contador) throw new Error('contador'); // passkey copiada
  return n;
}

/** "Chrome 159 em Windows", a partir do User-Agent. */
export function aparelho(ua = '') {
  const so = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Outro';
  const n = /(Edg|OPR|SamsungBrowser|Firefox|FxiOS|CriOS|Chrome)\/(\d+)/;
  const m = /(Edg|OPR|SamsungBrowser)\/(\d+)/.exec(ua) || n.exec(ua) || (/Safari/.test(ua) ? ['', 'Safari', /Version\/(\d+)/.exec(ua)?.[1] || ''] : null);
  const nomes: Record<string, string> = { Edg: 'Edge', OPR: 'Opera', SamsungBrowser: 'Samsung Internet', FxiOS: 'Firefox', CriOS: 'Chrome' };
  return { so, navegador: m ? `${nomes[m[1]] || m[1]} ${m[2]}`.trim() + ` em ${so}` : so };
}
