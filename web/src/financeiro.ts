import { useEffect, useState } from 'react';
import { api } from './api';

export const FORMAS: [string, string][] = [
  ['dinheiro', 'Dinheiro'], ['pix', 'Pix'], ['credito', 'Cartão de crédito'], ['debito', 'Cartão de débito'], ['cartao_cadastrado', 'Cartão cadastrado'],
  ['cortesia', 'Cortesia'], ['convenio', 'Convênio'], ['outros', 'Outros'], ['vale_presente', 'Vale presente'], ['navalha_pay', 'Navalha Pay'],
  ['boleto', 'Boleto'], ['transferencia', 'Transferência'],
];

/** Formas de pagamento de comanda ativas (Financeiro → Cadastros → Formas de pagamento → De comanda). */
export function useFormasComanda() {
  const [formas, setFormas] = useState<any[]>([]);
  useEffect(() => { api.get('/financeiro/cadastros/formas-comanda').then((r) => setFormas(r.data)).catch(() => {}); }, []);
  return formas;
}
export const nomeForma = (f?: string | null) => FORMAS.find(([k]) => k === f)?.[1] || (f ? f : '—');
export const CORES_FORMA: Record<string, string> = {
  dinheiro: '#1FAF74', pix: '#14B8A6', credito: 'var(--nv-primaria)', debito: '#7C3AED', cartao_cadastrado: '#4F46E5', boleto: '#F59E0B', transferencia: '#6F6050',
  cortesia: '#EC4899', convenio: '#0EA5E9', outros: '#9E856C', vale_presente: '#F97316', navalha_pay: '#77532D',
};

/** Converte texto digitado em valor monetário (máscara de centavos). */
export const lerDinheiro = (s: string) => Number(String(s).replace(/\D/g, '') || 0) / 100;
