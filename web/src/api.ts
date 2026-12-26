import axios from 'axios';
import { io } from 'socket.io-client';
import Swal from 'sweetalert2';
import { sair, store } from './store';

export const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((cfg) => {
  const t = store.getState().auth.token;
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});
api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401 && !err.config?.url?.includes('/auth/login')) store.dispatch(sair());
    if (err.response?.status === 402) window.dispatchEvent(new Event('navalha:pausado'));
    return Promise.reject(err);
  },
);

/** Sair da conta: encerra a sessão no servidor e volta ao login, mesmo sem internet. */
export const sairDaConta = () => api.delete('/usuario/sessoes/atual', { timeout: 3000 }).catch(() => {}).finally(() => store.dispatch(sair()));

export const erroMsg = (e: any) => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join('\n') : m || e?.message || 'Erro inesperado.';
};

// 402 = teste ou plano vencido: a tela de planos já explica.
export const alertaErro = (e: any): Promise<any> => e?.response?.status === 402 ? Promise.resolve() : Swal.fire({ icon: 'error', title: 'Ops', text: erroMsg(e), confirmButtonColor: 'var(--nv-primaria)' });
export const toast = (title: string, icon: 'success' | 'error' | 'info' = 'success') =>
  Swal.fire({ toast: true, position: 'top-end', timer: 2500, showConfirmButton: false, icon, title });
export const confirmar = async (title: string, text?: string) =>
  (await Swal.fire({ icon: 'warning', title, text, showCancelButton: true, confirmButtonText: 'Sim', cancelButtonText: 'Cancelar', confirmButtonColor: 'var(--nv-primaria)' })).isConfirmed;

export const socket = io({ autoConnect: true, transports: ['websocket'], auth: (cb) => cb({ token: store.getState().auth.token }) });
// Os avisos em tempo real são por barbearia: reconecta quando muda quem está logado.
let tokenAtual: string | null = null;
store.subscribe(() => {
  const t = store.getState().auth.token;
  if (t !== tokenAtual) { tokenAtual = t; socket.disconnect().connect(); }
});

export const brl = (v: number) => (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dataBR = (ymd: string) => (ymd ? ymd.slice(0, 10).split('-').reverse().join('/') : '');
export const iniciais = (n: string) => n.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
export const whatsapp = (tel?: string, texto?: string) => `https://wa.me/55${(tel || '').replace(/\D/g, '')}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
