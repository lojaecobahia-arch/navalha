import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Autocomplete, Box, Button, Checkbox, FormControlLabel, Grid, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import Description from '@mui/icons-material/Description';
import Secao, { baixarCSV } from '../components/Secao';
import { BotaoFiltrar, COR, Nada } from '../components/Fin';
import { api, alertaErro, brl, dataBR } from '../api';
import { ymd } from '../datas';
import { atalhos } from './TransacoesFin';

type Opcoes = {
  filiais: { id: number; nome: string }[]; profissionais: { id: number; nome: string; ativo: number }[]; planos: { id: number; nome: string }[];
  clientes: { id: number; nome: string }[]; servicos: { id: number; nome: string }[]; produtos: { id: number; nome: string }[];
  categorias: string[]; como_conheceu: string[];
};
type Col = { k: string; t: string; f?: 'brl' | 'data' | 'dh' | 'pct' | 'int' | 'lista' };
type Bloco = { titulo?: string; colunas: Col[]; linhas: any[]; rodape?: string };
type Resultado = { blocos: Bloco[]; resumo?: string };

/** Filtros possíveis. "periodo" = Data Inicial e Data Final. */
type Filtro = 'periodo' | 'filial' | 'profissional' | 'cliente' | 'plano' | 'planos' | 'motivo' | 'vendedor' | 'status_plano' | 'status' | 'status_cliente'
  | 'origem' | 'origem_pwa' | 'clube' | 'clube2' | 'servicos' | 'produtos' | 'categorias' | 'inativos' | 'tipo_novo' | 'como_conheceu' | 'ausentes';

type Spec = { titulo: string; filtros: Filtro[]; obrig?: Filtro[]; limite?: number; vazio?: string; novo?: boolean };

export const RELATORIOS: Record<string, Spec> = {
  'alteracoes-assinaturas': { titulo: 'Alterações nas assinaturas', filtros: ['periodo'] },
  cancelados: { titulo: 'Cancelados por período', filtros: ['periodo', 'plano', 'motivo'] },
  'transacoes-assinaturas': { titulo: 'Histórico de Transações', filtros: ['periodo', 'cliente', 'plano'] },
  'quantidade-assinantes': { titulo: 'Quantidade de assinantes', filtros: ['cliente', 'plano', 'status_plano'], obrig: ['status_plano'] },
  'vendas-novas': { titulo: 'Vendas novas por período', filtros: ['periodo', 'plano'] },
  'vendas-origem': { titulo: 'Vendas por origem', filtros: ['periodo', 'vendedor'] },
  estornos: { titulo: 'Estornos', filtros: ['periodo'], limite: 60, vazio: 'Nenhum estorno encontrado no período.', novo: true },
  movimentacoes: { titulo: 'Movimentações', filtros: ['periodo', 'cliente', 'filial', 'profissional', 'inativos'] },
  vendas: { titulo: 'Vendas', filtros: ['periodo', 'filial', 'profissional', 'categorias', 'produtos', 'servicos', 'inativos'] },
  frequencia: { titulo: 'Frequência do cliente', filtros: ['periodo', 'planos', 'filial', 'clube'] },
  'historico-agendamentos': { titulo: 'Histórico de agendamentos', filtros: ['periodo', 'filial', 'status', 'status_cliente', 'profissional', 'origem', 'inativos'] },
  'venda-produtos': { titulo: 'Histórico de venda produtos', filtros: ['periodo', 'produtos', 'filial', 'profissional', 'inativos'], obrig: ['produtos'] },
  servicos: { titulo: 'Serviços', filtros: ['periodo', 'clube2', 'servicos', 'filial', 'profissional', 'inativos'] },
  'periodo-servico': { titulo: 'Período e serviço', filtros: ['periodo', 'servicos', 'filial', 'profissional', 'inativos'], obrig: ['servicos', 'filial', 'profissional'] },
  aniversariantes: { titulo: 'Aniversariantes por período', filtros: ['periodo'] },
  avaliacao: { titulo: 'Avaliação', filtros: ['periodo', 'filial', 'profissional', 'cliente', 'inativos'] },
  captacao: { titulo: 'Captação de clientes', filtros: ['periodo', 'como_conheceu'] },
  ausentes: { titulo: 'Clientes ausentes', filtros: ['ausentes'] },
  'sem-preferencia': { titulo: 'Clientes sem preferência', filtros: ['periodo', 'filial', 'profissional', 'origem_pwa', 'inativos'] },
  'lista-espera': { titulo: 'Lista de espera de plano', filtros: ['plano'] },
  'novos-clientes': { titulo: 'Novos clientes', filtros: ['periodo', 'tipo_novo'], obrig: ['tipo_novo'] },
  'comissao-produtos': { titulo: 'Comissão de produtos', filtros: ['periodo', 'filial', 'profissional', 'produtos', 'inativos'] },
  'comissoes-servicos': { titulo: 'Comissões de serviços', filtros: ['periodo', 'filial', 'profissional', 'inativos'] },
  documentos: { titulo: 'Documentos', filtros: ['periodo'] },
  'ticket-distintos': { titulo: 'Ticket médio de clientes distintos', filtros: ['periodo', 'filial', 'profissional', 'categorias'] },
  'ticket-atendimento': { titulo: 'Ticket médio por atendimento', filtros: ['periodo', 'filial', 'profissional', 'categorias'] },
};

const MOTIVOS = ['Disponibilidade de horário', 'Financeiro', 'Frequência', 'Insatisfação com o atendimento', 'Mudança de bairro', 'Mudança de cidade',
  'Não quis informar', 'Reajuste', 'Saída de profissional', 'Upgrade / Downgrade', 'Cashback', 'Retentativas de cobrança excedidas'];
const DIAS = [7, 14, 21, 28, 60, 90, 180, 365];
const ROTULO: Record<string, string> = { servicos: 'Serviços', produtos: 'Produtos', filial: 'Filial', profissional: 'Profissional' };

const fmt = (v: any, f?: Col['f']) => {
  if (v === null || v === undefined || v === '') return '—';
  if (f === 'brl') return brl(Number(v));
  if (f === 'data') return dataBR(String(v));
  if (f === 'dh') return `${dataBR(String(v))} ${String(v).slice(11, 16)}`;
  if (f === 'pct') return `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
  return String(v);
};

let cacheOpcoes: Opcoes | null = null;
export function useOpcoes() {
  const [o, setO] = useState<Opcoes | null>(cacheOpcoes);
  useEffect(() => { if (!cacheOpcoes) api.get('/relatorios/opcoes').then((r) => { cacheOpcoes = r.data; setO(r.data); }).catch(alertaErro); }, []);
  return o;
}

export default function Relatorio() {
  const { slug = '' } = useParams();
  const spec = RELATORIOS[slug];
  const opc = useOpcoes();
  const hoje = new Date();
  const inicial = () => ({ de: ymd(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), ate: ymd(hoje), inicial: '', final: '', inativos: false } as Record<string, any>);
  const [f, setF] = useState<Record<string, any>>(inicial);
  const [res, setRes] = useState<(Resultado & { de?: string; ate?: string }) | null>(null);
  const [carregando, setCarregando] = useState(false);
  useEffect(() => { setF(inicial()); setRes(null); }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const profs = useMemo(() => (opc?.profissionais || []).filter((p) => f.inativos || p.ativo), [opc, f.inativos]);
  if (!spec) return <Typography>Relatório não encontrado.</Typography>;
  const tem = (x: Filtro) => spec.filtros.includes(x);
  const obr = (x: Filtro) => (spec.obrig?.includes(x) ? ' *' : '');

  const filtrar = async (filtro = f) => {
    for (const o of spec.obrig || []) {
      const v = filtro[o === 'status_plano' ? 'status_plano' : o === 'tipo_novo' ? 'tipo' : o];
      if (!v || (Array.isArray(v) && !v.length)) return alertaErro({ message: `O campo ${(ROTULO[o] || o).toLowerCase()} é obrigatório.` });
    }
    const p: Record<string, any> = {};
    if (tem('periodo')) { p.de = filtro.de; p.ate = filtro.ate; }
    for (const k of ['filial', 'profissional', 'plano', 'motivo', 'vendedor', 'status', 'status_cliente', 'origem', 'clube', 'como_conheceu', 'tipo', 'inicial', 'final'])
      if (filtro[k]) p[k] = filtro[k];
    if (filtro.cliente) p.cliente = filtro.cliente.id;
    if (filtro.status_plano) p.status = filtro.status_plano;
    for (const k of ['planos', 'servicos', 'produtos']) if (filtro[k]?.length) p[k] = filtro[k].map((x: any) => x.id).join(',');
    if (filtro.categorias?.length) p.categorias = filtro.categorias.join('|');
    if (filtro.inativos) p.inativos = 1;
    setCarregando(true);
    try {
      const r = await api.get(`/relatorios/${slug}`, { params: p });
      setRes({ ...r.data, de: p.de, ate: p.ate });
    } catch (e) { alertaErro(e); } finally { setCarregando(false); }
  };

  const csv = () => {
    if (!res) return;
    const linhas: (string | number)[][] = [];
    const cab = res.blocos[0]?.colunas.map((c) => c.t) || [];
    const multi = res.blocos.length > 1;
    for (const b of res.blocos) {
      if (multi) linhas.push([b.titulo || '']);
      if (multi) linhas.push(b.colunas.map((c) => c.t));
      for (const l of b.linhas) linhas.push(b.colunas.map((c) => (c.f === 'brl' || c.f === 'int' || c.f === 'pct' ? l[c.k] ?? '' : fmt(l[c.k], c.f).replace(/\n/g, ' · '))));
      if (b.rodape) linhas.push([b.rodape]);
    }
    baixarCSV(`${slug}.csv`, multi ? [spec.titulo] : cab, linhas);
  };

  const campo = (x: Filtro) => {
    const sel = (k: string, label: string, itens: [string | number, string][], todos = 'Todos') => (
      <TextField select fullWidth label={label} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
        {todos && <MenuItem value="">{todos}</MenuItem>}
        {itens.map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
      </TextField>
    );
    const multi = (k: string, label: string, itens: any[]) => (
      <Autocomplete multiple options={itens} value={f[k] || []} getOptionLabel={(o: any) => o.nome ?? o} isOptionEqualToValue={(a: any, b: any) => (a.id ?? a) === (b.id ?? b)}
        onChange={(_, v) => setF({ ...f, [k]: v })} renderInput={(pr) => <TextField {...pr} label={label} placeholder="Selecione" />} />
    );
    switch (x) {
      case 'periodo': return [
        <TextField key="de" fullWidth type="date" label="Data Inicial *" value={f.de} onChange={(e) => setF({ ...f, de: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />,
        <TextField key="ate" fullWidth type="date" label="Data Final *" value={f.ate} onChange={(e) => setF({ ...f, ate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />];
      case 'filial': return sel('filial', `Filial${obr(x)}`, (opc?.filiais || []).map((o) => [o.id, o.nome]), obr(x) ? '' : 'Todas');
      case 'profissional': return sel('profissional', `Profissional${obr(x)}`, profs.map((o) => [o.id, o.nome]), obr(x) ? '' : 'Todos');
      case 'cliente': return (
        <Autocomplete options={opc?.clientes || []} value={f.cliente || null} getOptionLabel={(o) => o.nome} onChange={(_, v) => setF({ ...f, cliente: v })}
          renderInput={(pr) => <TextField {...pr} label="Cliente" placeholder="Todos" />} />);
      case 'plano': return sel('plano', 'Plano', (opc?.planos || []).map((o) => [o.id, o.nome]));
      case 'planos': return multi('planos', 'Planos', opc?.planos || []);
      case 'servicos': return multi('servicos', `Serviços${obr(x)}`, opc?.servicos || []);
      case 'produtos': return multi('produtos', `Produtos${obr(x)}`, opc?.produtos || []);
      case 'categorias': return multi('categorias', 'Categorias', opc?.categorias || []);
      case 'motivo': return sel('motivo', 'Motivo', MOTIVOS.map((m) => [m, m]));
      case 'vendedor': return sel('vendedor', 'Quem vendeu?', [['recepcao', 'Recepção'], ...profs.map((o) => [o.id, o.nome] as [number, string])]);
      case 'status_plano': return sel('status_plano', 'Status plano *', [['ativo', 'Ativo'], ['inativo', 'Inativo'], ['todos', 'Todos']], '');
      case 'status': return sel('status', 'Status', [['agendado', 'Agendado'], ['cancelado', 'Cancelado'], ['finalizado', 'Finalizado']]);
      case 'status_cliente': return sel('status_cliente', 'Status do cliente', [['aguardando', 'Aguardando'], ['faltou', 'Faltou'], ['confirmado', 'Confirmado']]);
      case 'origem': return sel('origem', 'Origem', [['app', 'App'], ['recepcao', 'Recepção']]);
      case 'origem_pwa': return sel('origem', 'Origem', [['app', 'PWA'], ['recepcao', 'Recepção']], 'Todas');
      case 'clube': return sel('clube', 'Possui clube', [['sim', 'Sim'], ['nao', 'Não']]);
      case 'clube2': return sel('clube', 'Clube', [['com', 'Com clube'], ['sem', 'Sem clube']]);
      case 'tipo_novo': return sel('tipo', 'Tipo *', [['cadastro', 'Cadastro'], ['primeira_visita', 'Primeira visita']], '');
      case 'como_conheceu': return sel('como_conheceu', 'Como conheceu', (opc?.como_conheceu || []).map((c) => [c, c]));
      case 'ausentes': return [
        sel('inicial', 'Período inicial *', DIAS.map((d) => [d, `${d} dias`]), ''), sel('final', 'Período final *', DIAS.map((d) => [d, `${d} dias`]), '')];
      default: return null;
    }
  };

  const campos: { k: string; el: ReactNode }[] = spec.filtros.filter((x) => x !== 'inativos').flatMap((x): { k: string; el: ReactNode }[] => {
    const c = campo(x);
    return Array.isArray(c) ? c.map((el, i) => ({ k: `${x}${i}`, el })) : c ? [{ k: x, el: c }] : [];
  });
  const vazio = <Nada />;
  const total = res ? res.blocos.reduce((s, b) => s + b.linhas.length, 0) : 0;

  return (
    <Box>
      <Secao titulo="Filtros" sub={spec.novo ? `Preencha os filtros abaixo. O período de busca é limitado a ${spec.limite} dias.` : 'Preencha os filtros abaixo.'}
        acoes={spec.novo ? <Button onClick={() => { setF(inicial()); setRes(null); }}>Limpar filtros</Button> : undefined}>
        {spec.novo && tem('periodo') && (
          <Stack direction="row" spacing={1} mb={2.5} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography fontSize={14} color="text.secondary">Atalho:</Typography>
            {atalhos().map(([t, a, b]) => (
              <Button key={t} size="small" variant={f.de === a && f.ate === b ? 'contained' : 'outlined'} sx={{ borderRadius: 5, textTransform: 'none' }}
                onClick={() => setF({ ...f, de: a, ate: b })}>{t}</Button>
            ))}
          </Stack>
        )}
        <Grid container spacing={2.5} alignItems="center">
          {campos.map(({ k, el }) => <Grid key={k} size={{ xs: 12, sm: 6, md: 3 }}>{el}</Grid>)}
          {tem('inativos') && (
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <FormControlLabel control={<Checkbox checked={!!f.inativos} onChange={(e) => setF({ ...f, inativos: e.target.checked })} />} label="Mostrar registros inativos?" />
            </Grid>
          )}
          <Grid size={{ xs: 12, sm: 6, md: 2 }}>
            {spec.novo ? <Button fullWidth variant="contained" size="large" disabled={carregando} onClick={() => filtrar()}>Filtrar</Button>
              : <BotaoFiltrar onClick={() => filtrar()} />}
          </Grid>
        </Grid>
        {!spec.novo && tem('periodo') && (
          <Stack direction="row" spacing={1} mt={2} flexWrap="wrap" useFlexGap>
            {atalhos().map(([t, a, b]) => (
              <Button key={t} size="small" variant="contained" onClick={() => { const n = { ...f, de: a, ate: b }; setF(n); filtrar(n); }}
                sx={{ bgcolor: COR.lilas, textTransform: 'none', fontWeight: 600, '&:hover': { bgcolor: 'var(--nv-primaria-media)' } }}>{t}</Button>
            ))}
          </Stack>
        )}
      </Secao>

      <Secao titulo="Resultados" sub={spec.novo && res ? `${spec.titulo} realizados — ${dataBR(res.de || '')} a ${dataBR(res.ate || '')} · ${total} registros` : undefined}>
        {!res || !total ? (spec.novo && res ? <Typography color="text.secondary" textAlign="center" py={4}>{spec.vazio}</Typography> : vazio) : (
          <>
            <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography fontWeight={600}>{res.resumo || ''}</Typography>
              <Button variant="contained" startIcon={<Description />} onClick={csv} sx={{ bgcolor: COR.lilas, '&:hover': { bgcolor: 'var(--nv-primaria-media)' } }}>CSV</Button>
            </Stack>
            <Stack spacing={3}>
              {res.blocos.map((b, i) => (
                <Box key={i}>
                  {b.titulo && <Typography fontWeight={700} fontSize={17} mb={1}>{b.titulo}</Typography>}
                  <Box sx={{ border: '1px solid #F3EFEB', overflowX: 'auto' }}>
                    <Table size="small" sx={{ '& td, & th': { borderRight: '1px solid #F3EFEB', whiteSpace: 'nowrap' }, '& td': { py: 1.2 } }}>
                      <TableHead>
                        <TableRow>{b.colunas.map((c) => <TableCell key={c.k} sx={{ fontWeight: 600, py: 1.6 }} align={['brl', 'int', 'pct'].includes(c.f || '') ? 'right' : 'left'}>{c.t}</TableCell>)}</TableRow>
                      </TableHead>
                      <TableBody>
                        {!b.linhas.length && <TableRow><TableCell colSpan={b.colunas.length} align="center" sx={{ color: 'text.secondary' }}>Nenhum resultado!</TableCell></TableRow>}
                        {b.linhas.slice(0, 1500).map((l, j) => (
                          <TableRow key={j} sx={{ bgcolor: j % 2 === 0 ? '#FAF9F7' : undefined }}>
                            {b.colunas.map((c) => (
                              <TableCell key={c.k} align={['brl', 'int', 'pct'].includes(c.f || '') ? 'right' : 'left'} sx={{ whiteSpace: c.f === 'lista' ? 'pre-line !important' : undefined }}>
                                {fmt(l[c.k], c.f)}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </Box>
                  {b.linhas.length > 1500 && <Typography fontSize={13} color="text.secondary" mt={1}>Mostrando 1.500 de {b.linhas.length} linhas. Baixe o CSV para ver todas.</Typography>}
                  {b.rodape && <Typography fontWeight={600} mt={1}>{b.rodape}</Typography>}
                </Box>
              ))}
            </Stack>
          </>
        )}
      </Secao>
    </Box>
  );
}
