import { useEffect, useState } from 'react';
import { api } from './api';
import { store } from './store';

export type ModuloPlano = { chave: string; nome: string; descricao: string; plano: string; ativo: boolean; liberado: boolean; em_breve?: boolean; do_plano?: boolean; excecao?: boolean | null };
export type AddonPlano = { chave: string; nome: string; area: string; descricao: string; preco: number; ativo: boolean; liberado: boolean; em_breve?: boolean; excecao?: boolean | null };
export type PlanoInfo = {
  criador: boolean; empresa: any; planos: any[]; faixas: { ate: number | null; pct: number; fixo: number }[]; faixa_atual: number; assinantes: number;
  modulos: ModuloPlano[]; addons: AddonPlano[]; faturas: any[]; solicitacoes: any[]; pix: boolean;
};

const CHAVE_VER_COMO = 'navalha_ver_como_cliente';
let cache: PlanoInfo | null = null;
let pedido: Promise<PlanoInfo> | null = null;
const ouvintes = new Set<(p: PlanoInfo | null) => void>();

export function recarregarPlano() {
  pedido = api.get('/plataforma/minha').then((r) => { cache = r.data; ouvintes.forEach((o) => o(cache)); return r.data; })
    .catch((e) => { pedido = null; throw e; });
  return pedido;
}
export function limparPlano() { cache = null; pedido = null; ouvintes.forEach((o) => o(null)); }

// Outro login não pode ver o plano de quem saiu.
let usuario = store.getState().auth.user?.id;
store.subscribe(() => { const id = store.getState().auth.user?.id; if (id !== usuario) { usuario = id; limparPlano(); } });
// A API recusou por teste ou plano vencido: recarrega para abrir a tela de planos.
window.addEventListener('navalha:pausado', () => { if (cache?.empresa.situacao.acesso) recarregarPlano().catch(() => {}); });

/** O criador pode olhar o painel como a barbearia vê (com as travas do plano). */
export const verComoCliente = () => localStorage.getItem(CHAVE_VER_COMO) === '1';
export function alternarVerComoCliente() {
  localStorage.setItem(CHAVE_VER_COMO, verComoCliente() ? '0' : '1');
  ouvintes.forEach((o) => o(cache));
}

export function usePlano() {
  const [p, setP] = useState<PlanoInfo | null>(cache);
  const [, forcar] = useState(0);
  useEffect(() => {
    const o = (v: PlanoInfo | null) => { setP(v); forcar((n) => n + 1); };
    ouvintes.add(o);
    if (!cache) (pedido || recarregarPlano()).then(o).catch(() => {});
    return () => { ouvintes.delete(o); };
  }, []);
  return p;
}

/** Este módulo (ou 'addon:x') está liberado para quem está logado? Enquanto carrega, libera. */
export function liberado(p: PlanoInfo | null, chave?: string) {
  if (!chave || !p) return true;
  if (p.criador && !verComoCliente()) return true;
  if (chave.startsWith('addon:')) return !!p.addons.find((a) => `addon:${a.chave}` === chave)?.ativo;
  return !!p.modulos.find((m) => m.chave === chave)?.ativo;
}

export const nomePlano = (p: PlanoInfo | null) => p?.empresa.status === 'teste' ? 'Teste grátis' : p?.planos.find((x) => x.chave === p.empresa?.plano)?.nome?.replace('Navalha ', 'Plano ') || 'Plano';
export const NOME_PLANO: Record<string, string> = { start: 'Plano Start', essential: 'Plano Essential', full: 'Plano Full' };
