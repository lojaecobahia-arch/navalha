import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Button, Card, Chip, Collapse, Divider, Grid, IconButton, LinearProgress, MenuItem, Stack, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import TuneOutlined from '@mui/icons-material/TuneOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import InsertDriveFileOutlined from '@mui/icons-material/InsertDriveFileOutlined';
import { api, alertaErro, brl, confirmar, dataBR, toast } from '../api';
import { ymd } from '../datas';
import { useOpcoes } from './Relatorios';

const pct = (n: number) => `${(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const int = (n: number) => (n || 0).toLocaleString('pt-BR');

/** Atalhos do Faturamento (até 365 dias). */
function atalhosFat(): [string, string, string][] {
  const h = new Date();
  const d = (y: number, m: number, dd: number) => ymd(new Date(y, m, dd));
  const Y = h.getFullYear(), M = h.getMonth(), D = h.getDate(), w = h.getDay() || 7;
  return [
    ['Mês passado', d(Y, M - 1, 1), d(Y, M, 0)], ['Mês atual', d(Y, M, 1), ymd(h)], ['Últimos 30 dias', d(Y, M, D - 29), ymd(h)],
    ['Últimos 6 meses', d(Y, M - 5, 1), ymd(h)], ['Último ano', d(Y - 1, M, D + 1), ymd(h)],
    ['Semana passada', d(Y, M, D - w - 6), d(Y, M, D - w)], ['Semana atual', d(Y, M, D - w + 1), ymd(h)], ['Hoje', ymd(h), ymd(h)],
  ];
}

function Rotulo({ children }: { children: ReactNode }) {
  return <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: 1.2, color: 'text.secondary', textTransform: 'uppercase' }}>{children}</Typography>;
}
function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <Card sx={{ p: 3, height: '100%' }}><Rotulo>{titulo}</Rotulo><Box mt={1.5}>{children}</Box></Card>;
}
function Linha({ a, b, forte }: { a: ReactNode; b: ReactNode; forte?: boolean }) {
  return (
    <Stack direction="row" justifyContent="space-between" py={0.7}>
      <Typography color={forte ? 'text.primary' : 'text.secondary'} fontWeight={forte ? 700 : 400}>{a}</Typography>
      <Typography fontWeight={forte ? 700 : 600}>{b}</Typography>
    </Stack>
  );
}
function Barra({ partes }: { partes: { pct: number; cor: string }[] }) {
  return (
    <Stack direction="row" sx={{ height: 10, borderRadius: 5, overflow: 'hidden', bgcolor: '#F4F1EE', my: 1 }}>
      {partes.map((p, i) => <Box key={i} sx={{ width: `${p.pct}%`, bgcolor: p.cor }} />)}
    </Stack>
  );
}
function Tabela({ cab, linhas, dir = [] }: { cab: string[]; linhas: ReactNode[][]; dir?: number[] }) {
  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Table size="small">
        <TableHead><TableRow>{cab.map((c, i) => <TableCell key={c} align={dir.includes(i) ? 'right' : 'left'} sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{c}</TableCell>)}</TableRow></TableHead>
        <TableBody>
          {!linhas.length && <TableRow><TableCell colSpan={cab.length} align="center" sx={{ color: 'text.secondary', py: 4 }}>Nada no período.</TableCell></TableRow>}
          {linhas.map((l, i) => <TableRow key={i} hover>{l.map((c, j) => <TableCell key={j} align={dir.includes(j) ? 'right' : 'left'} sx={{ whiteSpace: 'nowrap' }}>{c}</TableCell>)}</TableRow>)}
        </TableBody>
      </Table>
    </Box>
  );
}

export default function Faturamento() {
  const opc = useOpcoes();
  const nav = useNavigate();
  const ini = { de: '', ate: '', filial: '', profissional: '', forma: '', origem: '' };
  const [f, setF] = useState(ini);
  const [mais, setMais] = useState(false);
  const [r, setR] = useState<any>(null);
  const [aba, setAba] = useState(0);
  const [carregando, setCarregando] = useState(false);

  const filtrar = async (filtro = f) => {
    if (!filtro.de || !filtro.ate) return alertaErro({ message: 'Informe a data inicial e a data final.' });
    setCarregando(true);
    try {
      const p = Object.fromEntries(Object.entries(filtro).filter(([, v]) => v));
      setR((await api.get('/inteligencia/faturamento', { params: p })).data);
    } catch (e) { alertaErro(e); } finally { setCarregando(false); }
  };
  const exportar = async () => {
    try {
      const p = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
      await api.post('/exportacoes', p);
      toast('Arquivo pronto em Arquivos exportados');
      nav('/relatorios/exportados');
    } catch (e) { alertaErro(e); }
  };
  const g = r?.geral, a = r?.assinatura, c = r?.comanda, t = r?.tickets, pote = r?.pote;

  return (
    <Box>
      <Card sx={{ p: 4, mb: 3 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2}>
          <Box>
            <Typography variant="h5" fontWeight={700}>Faturamento</Typography>
            <Typography color="text.secondary">Confira e exporte tudo o que entrou no período, linha a linha.</Typography>
          </Box>
          <Tooltip title={r ? '' : 'Filtre um período para exportar'}>
            <span><Button variant="outlined" startIcon={<FileDownloadOutlined />} disabled={!r} onClick={exportar}>Exportar relatório</Button></span>
          </Tooltip>
        </Stack>
        <Divider sx={{ my: 3 }} />
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap mb={1}>
          {atalhosFat().map(([n, de, ate]) => (
            <Chip key={n} label={n} clickable color={f.de === de && f.ate === ate ? 'primary' : 'default'} variant={f.de === de && f.ate === ate ? 'filled' : 'outlined'}
              onClick={() => { const x = { ...f, de, ate }; setF(x); filtrar(x); }} />
          ))}
        </Stack>
        <Typography fontSize={13} color="text.secondary" mb={2.5}>O período de busca é limitado a 365 dias.</Typography>
        <Grid container spacing={2} alignItems="center">
          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}><TextField fullWidth type="date" label="DATA INICIAL *" value={f.de} onChange={(e) => setF({ ...f, de: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}><TextField fullWidth type="date" label="DATA FINAL *" value={f.ate} onChange={(e) => setF({ ...f, ate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
          <Grid size={{ xs: 12, sm: 6, md: 2 }}>
            <TextField select fullWidth label="FILIAL" value={f.filial} onChange={(e) => setF({ ...f, filial: e.target.value })}>
              <MenuItem value="">Todas</MenuItem>{(opc?.filiais || []).map((o) => <MenuItem key={o.id} value={o.id}>{o.nome}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 2 }}>
            <TextField select fullWidth label="PROFISSIONAL" value={f.profissional} onChange={(e) => setF({ ...f, profissional: e.target.value })}>
              <MenuItem value="">Todos</MenuItem>{(opc?.profissionais || []).filter((p) => p.ativo).map((o) => <MenuItem key={o.id} value={o.id}>{o.nome}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <Stack direction="row" spacing={1}>
              <Button startIcon={<TuneOutlined />} onClick={() => setMais(!mais)}>Mais filtros</Button>
              <Button onClick={() => { setF(ini); setR(null); }}>Limpar filtros</Button>
              <Button variant="contained" disabled={carregando} onClick={() => filtrar()}>Filtrar</Button>
            </Stack>
          </Grid>
        </Grid>
        <Collapse in={mais}>
          <Grid container spacing={2} mt={0.5}>
            <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
              <TextField select fullWidth label="FORMA DE PAGAMENTO" value={f.forma} onChange={(e) => setF({ ...f, forma: e.target.value })}>
                <MenuItem value="">Todas</MenuItem>
                {[['credito', 'Cartão de crédito'], ['debito', 'Cartão de débito'], ['pix', 'Pix'], ['dinheiro', 'Dinheiro']].map(([k, n]) => <MenuItem key={k} value={k}>{n}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
              <TextField select fullWidth label="ORIGEM" value={f.origem} onChange={(e) => setF({ ...f, origem: e.target.value })}>
                <MenuItem value="">Assinaturas e comandas</MenuItem><MenuItem value="assinaturas">Só assinaturas</MenuItem><MenuItem value="comandas">Só comandas</MenuItem>
              </TextField>
            </Grid>
          </Grid>
        </Collapse>
      </Card>

      {carregando && <LinearProgress sx={{ mb: 2 }} />}
      {!r ? (
        <Card sx={{ p: 6, textAlign: 'center' }}><Typography color="text.secondary">Escolha o período e clique em Filtrar para ver o faturamento.</Typography></Card>
      ) : (
        <>
          <Typography fontWeight={700} fontSize={18} mb={2}>Resultado <Typography component="span" color="text.secondary">{dataBR(r.de)} a {dataBR(r.ate)} · {int(r.registros)} registros</Typography></Typography>
          <Grid container spacing={3} mb={3}>
            <Grid size={{ xs: 12, md: 4 }}>
              <Bloco titulo="Totalizado geral">
                <Typography variant="h4" fontWeight={700}>{brl(g.faturamento)}</Typography>
                <Typography color="text.secondary" fontSize={14}>{int(r.registros)} registros · {int(r.clientes_distintos)} clientes distintos</Typography>
                <Box mt={2}><Rotulo>De onde veio</Rotulo></Box>
                <Barra partes={[{ pct: g.pct_assinaturas, cor: 'var(--nv-primaria)' }, { pct: g.pct_comandas, cor: '#2E7D5B' }]} />
                <Linha a={<><Box component="span" sx={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, bgcolor: 'var(--nv-primaria)', mr: 1 }} />Assinaturas {pct(g.pct_assinaturas)}</>} b={brl(g.assinaturas)} />
                <Linha a={<><Box component="span" sx={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, bgcolor: '#2E7D5B', mr: 1 }} />Comandas {pct(g.pct_comandas)}</>} b={brl(g.comandas)} />
                <Divider sx={{ my: 1 }} />
                <Linha a="Estornos" b={`− ${brl(g.estornos)}`} />
                <Linha forte a="Receita bruta" b={brl(g.receita)} />
                <Typography fontSize={12} color="text.secondary">Faturamento − estornos</Typography>
              </Bloco>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Bloco titulo="Totalizado assinatura">
                <Typography variant="h4" fontWeight={700}>{brl(a.valor)}</Typography>
                <Linha a="Assinaturas pagas" b={int(a.pagas)} />
                <Linha a="Pagamentos externos" b={int(a.externos)} />
                <Linha a="Estornos" b={int(a.estornos)} />
                <Box mt={2}><Rotulo>Origem da cobrança</Rotulo></Box>
                <Barra partes={[{ pct: a.pay.pct, cor: 'var(--nv-primaria)' }, { pct: a.manual.pct, cor: '#F59E0B' }]} />
                <Linha a={`Navalha Pay · ${int(a.pay.qtd)} mensalidades`} b={`${brl(a.pay.valor)} · ${pct(a.pay.pct)}`} />
                <Linha a={`Manual · ${int(a.manual.qtd)} mensalidades`} b={`${brl(a.manual.valor)} · ${pct(a.manual.pct)}`} />
              </Bloco>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Bloco titulo="Totalizado comanda">
                <Typography variant="h4" fontWeight={700}>{brl(c.valor)}</Typography>
                <Linha a="Comandas fechadas" b={int(c.fechadas)} />
                <Linha a="Itens vendidos" b={int(c.itens)} />
                <Linha a="Estornos" b={int(c.estornos)} />
                <Box mt={2}><Rotulo>O que foi vendido</Rotulo></Box>
                <Linha a={`Serviços · ${int(c.servicos.itens)} itens, ${int(c.servicos.extras)} extras`} b={brl(c.servicos.valor)} />
                <Linha a={`Produtos · ${int(c.produtos.itens)} itens com comissão`} b={brl(c.produtos.valor)} />
                <Linha a={`Outros · ${int(c.outros.itens)} itens sem comissão`} b={brl(c.outros.valor)} />
              </Bloco>
            </Grid>
          </Grid>

          <Card sx={{ p: 3, mb: 3 }}>
            <Typography fontWeight={700} fontSize={17}>Receita por tipo de cliente</Typography>
            <Typography color="text.secondary" mb={2}>Quanto vale um assinante e um avulso por mês</Typography>
            <Grid container spacing={2}>
              {[['Ticket da assinatura', brl(t.assinatura), `assinatura ÷ ${t.pagantes} pagantes`], ['Ticket do assinante', brl(t.assinante), 'assinatura + comanda ÷ pagantes'],
                ['Ticket do avulso', brl(t.avulso), `total avulso ÷ ${t.clientes_avulsos} clientes distintos`]].map(([n, v, s]) => (
                <Grid key={n} size={{ xs: 12, sm: 6, md: 3 }}>
                  <Box sx={{ border: '1px solid #F0ECE7', borderRadius: 3, p: 2.5, height: '100%' }}>
                    <Rotulo>{n}</Rotulo><Typography variant="h5" fontWeight={700} mt={1}>{v}</Typography><Typography fontSize={13} color="text.secondary">{s}</Typography>
                  </Box>
                </Grid>
              ))}
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Box sx={{ borderRadius: 3, p: 2.5, height: '100%', bgcolor: 'var(--nv-primaria)', color: '#fff' }}>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: 1.2, textTransform: 'uppercase', opacity: 0.85 }}>Assinante vale</Typography>
                  <Typography variant="h4" fontWeight={700} mt={1}>{t.vezes.toLocaleString('pt-BR')}×</Typography>
                  <Typography fontSize={13} sx={{ opacity: 0.85 }}>o que vale um cliente avulso por mês</Typography>
                </Box>
              </Grid>
            </Grid>
          </Card>

          <Card>
            <Tabs value={aba} onChange={(_, v) => setAba(v)} variant="scrollable" sx={{ px: 2, borderBottom: '1px solid #F0ECE7' }}>
              <Tab label="Distribuição do pote" /><Tab label={`Transações ${int(r.transacoes.length)}`} /><Tab label={`Estornos ${r.estornos_lista.length}`} />
              <Tab label={`Formas de pagamento ${r.formas.length}`} /><Tab label="Categorias" /><Tab label="Top itens" />
            </Tabs>
            <Box sx={{ p: 3 }}>
              {aba === 0 && <DistribuicaoPote pote={pote} />}
              {aba === 1 && <Tabela cab={['ID', 'Data', 'Filial', 'Origem', 'Referência', 'Cliente', 'Forma', 'Valor']} dir={[7]}
                linhas={r.transacoes.slice(0, 500).map((x: any) => [x.id, dataBR(x.data), x.filial, x.origem, x.referencia, x.cliente, x.forma, brl(x.valor)])} />}
              {aba === 2 && <Tabela cab={['ID', 'Data', 'Filial', 'Cliente', 'Forma', 'Valor']} dir={[5]}
                linhas={r.estornos_lista.map((x: any) => [x.id, dataBR(x.data), x.filial, x.cliente, x.forma, brl(x.valor)])} />}
              {aba === 3 && <Tabela cab={['Forma de pagamento', 'Registros', 'Valor', '% do faturamento']} dir={[1, 2, 3]}
                linhas={r.formas.map((x: any) => [x.nome, int(x.quantidade), brl(x.valor), pct(x.pct)])} />}
              {aba === 4 && <Tabela cab={['Categoria', 'Registros', 'Valor', '% do faturamento']} dir={[1, 2, 3]}
                linhas={r.categorias.map((x: any) => [x.nome, int(x.quantidade), brl(x.valor), pct(x.pct)])} />}
              {aba === 5 && <Tabela cab={['Item', 'Tipo', 'Quantidade', 'Valor']} dir={[2, 3]}
                linhas={r.top.map((x: any) => [x.nome, x.tipo, int(x.quantidade), brl(x.valor)])} />}
              {aba === 1 && r.transacoes.length > 500 && <Typography fontSize={13} color="text.secondary" mt={1}>Mostrando 500 de {int(r.transacoes.length)}. Use Exportar relatório para ter todas as linhas.</Typography>}
            </Box>
          </Card>
        </>
      )}
    </Box>
  );
}

/** Aba "Distribuição do pote" do Faturamento: prévia do que vai para os profissionais. */
export function DistribuicaoPote({ pote }: { pote: any }) {
  const T = pote.total;
  return (
    <Box>
      <Box sx={{ bgcolor: '#FAF8F6', borderRadius: 3, p: 2.5, mb: 3 }}>
        <Rotulo>Política da empresa</Rotulo>
        <Typography mt={1}>Base de cálculo do pote: <b>Bruto − estornos</b> das assinaturas pagas no período. Pote de <b>{pote.pct}%</b>, dividido pelas fichas dos serviços de assinante.</Typography>
      </Box>
      <Grid container spacing={2} mb={3}>
        {[['Base do pote', brl(T.base), `${int(T.assinantes_pagantes)} mensalidades`], [`Pote base · ${pote.pct}%`, brl(T.pote), 'do que entrou de assinatura'],
          ['Prévia a pagar aos profissionais', brl(T.pago), `${int(T.fichas)} fichas · ${int(T.servicos)} serviços`], ['Fica na empresa', brl(T.fica), `Margem ${pct(T.margem)}`]].map(([n, v, s]) => (
          <Grid key={n} size={{ xs: 12, sm: 6, md: 3 }}>
            <Box sx={{ border: '1px solid #F0ECE7', borderRadius: 3, p: 2.5 }}><Rotulo>{n}</Rotulo><Typography variant="h5" fontWeight={700} mt={1}>{v}</Typography><Typography fontSize={13} color="text.secondary">{s}</Typography></Box>
          </Grid>
        ))}
      </Grid>
      <Typography fontWeight={700} mb={1}>Para onde vai a base do pote</Typography>
      <Barra partes={[{ pct: T.base ? (T.pago / T.base) * 100 : 0, cor: 'var(--nv-primaria)' }, { pct: T.base ? (T.fica / T.base) * 100 : 0, cor: '#E0D6CC' }]} />
      <Stack direction="row" spacing={3} mb={3}>
        <Typography fontSize={14}><Box component="span" sx={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, bgcolor: 'var(--nv-primaria)', mr: 1 }} />Profissionais {brl(T.pago)}</Typography>
        <Typography fontSize={14}><Box component="span" sx={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, bgcolor: '#E0D6CC', mr: 1 }} />Empresa {brl(T.fica)}</Typography>
      </Stack>
      <Typography fontWeight={700} mb={1}>Quanto vale cada 100 fichas</Typography>
      <Stack spacing={1} mb={3}>
        {pote.unidades.map((u: any) => {
          const max = Math.max(...pote.unidades.map((x: any) => x.a_cada_100), 1);
          return (
            <Stack key={u.filial_id} direction="row" spacing={2} alignItems="center">
              <Typography sx={{ width: 120 }}>{u.filial}</Typography>
              <Box flex={1}><Box sx={{ height: 22, borderRadius: 1, bgcolor: 'var(--nv-primaria)', width: `${(u.a_cada_100 / max) * 100}%`, minWidth: 4 }} /></Box>
              <Typography fontWeight={600} sx={{ width: 110, textAlign: 'right' }}>{brl(u.a_cada_100)}</Typography>
            </Stack>
          );
        })}
      </Stack>
      <Typography fontWeight={700} mb={1}>Pote por unidade</Typography>
      <Tabela cab={['Unidade', 'Base do pote', 'Pote base', 'Diferenciada', 'Prévia a pagar', 'Fica na empresa', 'Margem', 'Fichas', 'A cada 100 fichas', 'Com a diferenciada']} dir={[1, 2, 3, 4, 5, 6, 7, 8, 9]}
        linhas={[...pote.unidades.map((u: any) => [u.filial, brl(u.base), brl(u.pote), brl(u.diferenciada), brl(u.pago), brl(u.fica), pct(u.margem), int(u.fichas), brl(u.a_cada_100), brl(u.a_cada_100)]),
          [<b key="t">Total</b>, brl(T.base), brl(T.pote), brl(0), brl(T.pago), brl(T.fica), pct(T.margem), int(T.fichas), brl(T.a_cada_100), brl(T.a_cada_100)]]} />
    </Box>
  );
}

/** Arquivos exportados: ficam 3 dias e depois são apagados. */
export function ArquivosExportados() {
  const [lista, setLista] = useState<any[] | null>(null);
  const carregar = () => api.get('/exportacoes').then((r) => setLista(r.data)).catch(alertaErro);
  useEffect(() => { carregar(); }, []);
  const baixar = async (id: number) => {
    try {
      const { data } = await api.get(`/exportacoes/${id}/arquivo`);
      const el = document.createElement('a');
      el.href = URL.createObjectURL(new Blob([data.conteudo], { type: 'text/csv;charset=utf-8' }));
      el.download = data.arquivo;
      el.click();
      URL.revokeObjectURL(el.href);
    } catch (e) { alertaErro(e); }
  };
  const remover = async (id: number) => {
    if (!(await confirmar('Apagar este arquivo?'))) return;
    await api.delete(`/exportacoes/${id}`).catch(alertaErro);
    carregar();
  };
  const dh = (s: string) => `${dataBR(s)} ${s.slice(11, 16)}`;
  return (
    <Card sx={{ p: 4 }}>
      <Typography variant="h5" fontWeight={700}>Arquivos exportados</Typography>
      <Typography color="text.secondary" mb={3}>Os arquivos ficam disponíveis por 3 dias e depois são apagados.</Typography>
      <Tabela cab={['Arquivo', 'Período', 'Pedido em', 'Situação', 'Expira em', 'Ações']} dir={[5]}
        linhas={(lista || []).map((e) => [
          <Stack key="a" direction="row" spacing={1} alignItems="center"><InsertDriveFileOutlined fontSize="small" color="primary" /><span>{e.arquivo}</span></Stack>,
          e.de ? `${dataBR(e.de)} a ${dataBR(e.ate)}` : '—', `${dh(e.pedido_em)} · ${e.usuario}`,
          <Chip key="s" size="small" label="Pronto" sx={{ bgcolor: '#DCFCE7', color: '#166534', fontWeight: 600 }} />, dh(e.expira_em),
          <Stack key="b" direction="row" spacing={0.5} justifyContent="flex-end">
            <Button size="small" startIcon={<FileDownloadOutlined />} onClick={() => baixar(e.id)}>Baixar</Button>
            <IconButton size="small" onClick={() => remover(e.id)}><DeleteOutline fontSize="small" /></IconButton>
          </Stack>])} />
      {lista && !lista.length && <Typography color="text.secondary" fontSize={14} mt={1}>Use "Exportar relatório" no Faturamento para gerar um arquivo.</Typography>}
    </Card>
  );
}
