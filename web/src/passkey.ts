import { api } from './api';

const para = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const de = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Só existe em endereço seguro (https ou localhost). */
export const temPasskey = () => !!window.PublicKeyCredential;

export async function criarPasskey(senha: string, nome: string) {
  const { desafio, usuario, existentes } = (await api.post('/usuario/passkeys/desafio', { senha })).data;
  const c = (await navigator.credentials.create({ publicKey: {
    challenge: para(desafio), rp: { name: 'Navalha', id: location.hostname }, user: { id: para(usuario.id), name: usuario.email, displayName: usuario.nome },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], excludeCredentials: existentes.map((id: string) => ({ type: 'public-key', id: para(id) })),
  } })) as PublicKeyCredential;
  const r = c.response as AuthenticatorAttestationResponse, publicKey = r.getPublicKey();
  if (!publicKey) throw new Error('Este aparelho usa um tipo de passkey que o sistema não aceita.');
  await api.post('/usuario/passkeys', { nome, resposta: { id: c.id, clientDataJSON: de(r.clientDataJSON), authenticatorData: de(r.getAuthenticatorData()), publicKey: de(publicKey) } });
}

/** Segunda etapa do login com a passkey: devolve o mesmo que o login. */
export async function entrarComPasskey(etapa: string) {
  const { desafio, passkeys } = (await api.post('/auth/login/passkey/desafio', { desafio: etapa })).data;
  const c = (await navigator.credentials.get({ publicKey: { challenge: para(desafio), rpId: location.hostname, allowCredentials: passkeys.map((id: string) => ({ type: 'public-key', id: para(id) })) } })) as PublicKeyCredential;
  const r = c.response as AuthenticatorAssertionResponse;
  return (await api.post('/auth/login/passkey', { desafio: etapa, resposta: { id: c.id, clientDataJSON: de(r.clientDataJSON), authenticatorData: de(r.authenticatorData), signature: de(r.signature) } })).data;
}
