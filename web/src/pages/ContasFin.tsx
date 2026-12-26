import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Button, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, Tab, Tabs, TextField, Tooltip,
} from '@mui/material';
import Payments from '@mui/icons-material/Payments';
import AttachMoney from '@mui/icons-material/AttachMoney';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUp from '@mui/icons-material/KeyboardArrowUp';
import TaskAlt from '@mui/icons-material/TaskAlt';
import Undo from '@mui/icons-material/Undo';
import Secao from '../components/Secao';
import { BotaoFiltrar, CardTotal, COR, Nada, Opcoes, TabelaRegistros, botaoQuadrado, type Coluna } from '../components/Fin';
import { api, alertaErro, brl, confirmar, dataBR, toast } from '../api';
import { ymd } from '../datas';

const ORIGEM: Record<string, string> = { comanda: 'Comanda (caixa)', assinatura: 'Assinatura' };

export function useFiltrosFin() {
  const hoje = new Date();
  const semana = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 7);
  return useState<any>({ filial: '', descricao: '', categorias: [] as number[], de: ymd(semana), ate: ymd(hoje), status: '', forma: '', conta: '' });
}

export function CampoFilial({ value, onChange, obrigatorio, erro }: { value: any; onChange: (v: any) => void; obrigatorio?: boolean; erro?: boolean }) {
  const [filiais, setFiliais] = useState<any[]>([]);
  useEffect(() => { api.get('/cadastros/filiais').then((r) => setFiliais(r.data)).catch(alertaErro); }, []);
  return (
    <TextField select fullWidth label={`Filial${obrigatorio ? ' *' : ''}`} value={value} onChange={(e) => onChange(e.target.value)} error={erro}>
      {!obrigatorio && <MenuItem value="">Todas as filiais</MenuItem>}
      {filiais.map((f) => <MenuItem key={f.id} value={f.id}>{f.nome}</MenuItem>)}
    </TextField>
  );
}

const data = (label: string, value: string, onChange: (v: string) => void) => (
  <TextField type="date" fullWidth label={label} value={value} onChange={(e) => onChange(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
);

export default function ContasFin({ tipo }: { tipo: 'pagar' | 'receber' }) {
  const nav = useNavigate();
  const pagar = tipo === 'pagar';
  const [f, setF] = useFiltrosFin();
  const [avancados, setAvancados] = useState(false);
  const [cats, setCats] = useState<any[]>([]);
  const [formas, setFormas] = useState<any[]>([]);
  const [contas, setContas] = useState<any[]>([]);
  const [res, setRes] = useState<any>({ itens: [], taxas: [], totais: {} });
  const [aba, setAba] = useState(0);
  const [baixa, setBaixa] = useState<any | null>(null);

  useEffect(() => {
    api.get('/financeiro/cadastros/categorias', { params: { tipo } }).then((r) => setCats(r.data)).catch(alertaErro);
    api.get(`/financeiro/cadastros/${pagar ? 'formas-despesa' : 'formas-comanda'}`).then((r) => setFormas(r.data)).catch(alertaErro);
    api.get('/financeiro/cadastros/contas').then((r) => setContas(r.data)).catch(alertaErro);
  }, [tipo, pagar]);

  const carregar = useCallback((filtros = f) => {
    api.get(`/financeiro/contas-${tipo}`, { params: { ...filtros, categorias: filtros.categorias.join(',') } }).then((r) => setRes(r.data)).catch(alertaErro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipo]);
  useEffect(() => { carregar(); setAba(0); }, [carregar]);

  const t = res.totais;
  const rotStatus: Record<string, [string, any]> = pagar
    ? { pago: ['Pago', 'success'], vencido: ['Vencido', 'error'], aberto: ['A pagar', 'warning'] }
    : { pago: ['Recebido', 'success'], vencido: ['Não recebido', 'error'], aberto: ['A receber', 'warning'] };

  const baixar = async () => {
    try {
      const { data: r } = await api.patch(`/financeiro/movimentacoes/${baixa.mid}/baixar`, { pago_em: baixa.pago_em });
      toast(pagar ? (r.caixa ? 'Pago com dinheiro do caixa' : 'Conta paga') : 'Conta recebida');
      setBaixa(null); carregar();
    } catch (e) { alertaErro(e); }
  };
  const estornar = async (l: any) => {
    if (!(await confirmar(`Estornar ${pagar ? 'pagamento' : 'recebimento'}?`, `${l.descricao} · ${brl(l.valor_final)}`))) return;
    try { await api.patch(`/financeiro/movimentacoes/${l.mid}/estornar`); toast('Estornado'); carregar(); } catch (e) { alertaErro(e); }
  };
  const excluir = async (l: any) => {
    if (!(await confirmar('Excluir lançamento?', `${l.descricao} · ${brl(l.valor_final)}`))) return;
    try { await api.delete(`/financeiro/movimentacoes/${l.mid}`); toast('Excluído'); carregar(); } catch (e) { alertaErro(e); }
  };

  const colunas: Coluna<any>[] = [
    { titulo: 'Vencimento', valor: (l) => dataBR(l.vencimento) },
    { titulo: 'Descrição', valor: (l) => l.descricao },
    { titulo: 'Categoria', valor: (l) => [l.categoria, l.subcategoria].filter(Boolean).join(' / ') || '--' },
    { titulo: 'Forma de pagamento', valor: (l) => l.forma || '--' },
    { titulo: 'Conta bancária', valor: (l) => l.conta || (ORIGEM[l.origem] ?? '--') },
    { titulo: 'Valor', valor: (l) => brl(l.valor_final) },
    { titulo: 'Status', valor: (l) => rotStatus[l.status][0], render: (l) => <Chip size="small" label={rotStatus[l.status][0]} color={rotStatus[l.status][1]} variant="outlined" /> },
  ];
  const colTaxas: Coluna<any>[] = [
    { titulo: 'Data', valor: (l) => dataBR(l.pago_em) },
    { titulo: 'Descrição', valor: (l) => l.descricao },
    { titulo: 'Forma de pagamento', valor: (l) => l.forma },
    { titulo: 'Valor recebido', valor: (l) => brl(l.valor_final) },
    { titulo: 'Taxa (%)', valor: (l) => `${String(l.taxa_pct).replace('.', ',')}%` },
    { titulo: 'Taxa', valor: (l) => brl(l.taxa) },
  ];
  const opcoes = (l: any) => l.origem !== 'manual' ? <Chip size="small" label="Lançado pelo caixa" /> : (
    <Opcoes
      extra={l.status === 'pago'
        ? <Tooltip title="Estornar"><IconButton onClick={() => estornar(l)} sx={botaoQuadrado('#FFA800', '#E69700')}><Undo /></IconButton></Tooltip>
        : <Tooltip title={pagar ? 'Pagar' : 'Receber'}><IconButton onClick={() => setBaixa({ ...l, pago_em: ymd(new Date()) })} sx={botaoQuadrado(COR.lilas, '#BA8349')}><TaskAlt /></IconButton></Tooltip>}
      editar={l.status !== 'pago' ? () => nav(`/financeiro/${pagar ? 'despesa' : 'receita'}/${l.mid}`) : undefined}
      excluir={l.status !== 'pago' ? () => excluir(l) : undefined}
    />
  );

  return (
    <Box>
      <Secao titulo="Filtros" sub="Preencha os filtros abaixo.">
        <Box component="form" onSubmit={(e) => { e.preventDefault(); carregar(f); }}>
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={3}>
              <CampoFilial value={f.filial} onChange={(v) => setF({ ...f, filial: v })} />
              <TextField fullWidth label="Descrição" value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
            </Stack>
            <TextField select fullWidth label="Categorias" value={f.categorias} onChange={(e) => setF({ ...f, categorias: e.target.value as any })}
              slotProps={{ select: { multiple: true, renderValue: (s: any) => cats.filter((c) => s.includes(c.id)).map((c) => c.nome).join(', ') } }}>
              {cats.map((c) => <MenuItem key={c.id} value={c.id} sx={{ pl: c.pai_id ? 4 : 2 }}>{c.pai_id ? `${c.categoria_primaria} / ${c.nome}` : c.nome}</MenuItem>)}
            </TextField>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} alignItems="stretch" pt={1}>
              {data('Data inicial de vencimento', f.de, (v) => setF({ ...f, de: v }))}
              {data('Data final de vencimento', f.ate, (v) => setF({ ...f, ate: v }))}
              <Button variant="contained" onClick={() => setAvancados(!avancados)} startIcon={avancados ? <KeyboardArrowUp /> : <KeyboardArrowDown />}
                sx={{ bgcolor: COR.lilas, minWidth: 210, fontSize: 17, lineHeight: 1.3 }}>Filtros avançados</Button>
              <Box sx={{ minWidth: 210, display: 'flex', '& > button': { flex: 1 } }}><BotaoFiltrar type="submit" /></Box>
            </Stack>
            <Collapse in={avancados}>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} pt={1}>
                <TextField select fullWidth label="Status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
                  <MenuItem value="">Todos</MenuItem>
                  {Object.entries(rotStatus).map(([k, [r]]) => <MenuItem key={k} value={k}>{r}</MenuItem>)}
                </TextField>
                <TextField select fullWidth label="Forma de pagamento" value={f.forma} onChange={(e) => setF({ ...f, forma: e.target.value })}>
                  <MenuItem value="">Todas</MenuItem>
                  {formas.map((x) => <MenuItem key={x.id} value={x.id}>{x.nome}</MenuItem>)}
                </TextField>
                <TextField select fullWidth label="Conta bancária" value={f.conta} onChange={(e) => setF({ ...f, conta: e.target.value })}>
                  <MenuItem value="">Todas</MenuItem>
                  {contas.map((x) => <MenuItem key={x.id} value={x.id}>{x.nome}</MenuItem>)}
                </TextField>
              </Stack>
            </Collapse>
          </Stack>
        </Box>
      </Secao>

      <Secao titulo="Totalizadores">
        <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap mb={5}>
          <Button variant="contained" size="large" startIcon={<Payments />} onClick={() => nav('/financeiro/criar-despesa')}
            sx={{ bgcolor: COR.laranja, '&:hover': { bgcolor: '#C25A31' }, py: 1.3, px: 2.5, fontSize: 17 }}>Adicionar conta a pagar</Button>
          <Button variant="contained" size="large" startIcon={<AttachMoney />} onClick={() => nav('/financeiro/criar-receita')}
            sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc }, py: 1.3, px: 2.5, fontSize: 17 }}>Adicionar conta a receber</Button>
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(3, 1fr)', xl: 'repeat(4, 1fr)' }, gap: 4.5 }}>
          {pagar ? (
            <>
              <CardTotal titulo="Vencido" valor={brl(t.vencido || 0)} />
              <CardTotal titulo="A pagar" valor={brl(t.aPagar || 0)} />
              <CardTotal titulo="Pago" valor={brl(t.pago || 0)} />
              <CardTotal titulo="Total a pagar" valor={brl(t.total || 0)} />
              <CardTotal titulo="Taxas" valor={brl(t.taxas || 0)} />
              <CardTotal titulo="Total com taxas" valor={brl(t.totalComTaxas || 0)} />
            </>
          ) : (
            <>
              <CardTotal titulo="Não recebidos" valor={brl(t.naoRecebidos || 0)} />
              <CardTotal titulo="A receber" valor={brl(t.aReceber || 0)} />
              <CardTotal titulo="Recebido" valor={brl(t.recebido || 0)} />
              <CardTotal titulo="Total a receber" valor={brl(t.total || 0)} />
            </>
          )}
        </Box>
      </Secao>

      <Secao titulo="Listagem">
        <Tabs value={aba} onChange={(_, v) => setAba(v)} sx={{ mb: 2, '& .MuiTabs-indicator': { top: 0, height: 3 }, '& .MuiTab-root': { textTransform: 'none', fontSize: 17, color: 'text.primary' } }}>
          <Tab label="Movimentações" />
          {pagar && <Tab label="Taxas" />}
        </Tabs>
        {aba === 0 && <TabelaRegistros colunas={colunas} linhas={res.itens.map((l: any) => ({ ...l, id: l.uid, mid: l.id }))} nomeCsv={`contas-a-${tipo}.csv`} carregar={() => carregar(f)} opcoes={opcoes} vazio={<Nada />} />}
        {aba === 1 && pagar && <TabelaRegistros colunas={colTaxas} linhas={res.taxas.map((l: any) => ({ ...l, id: l.uid }))} nomeCsv="taxas.csv" carregar={() => carregar(f)} vazio={<Nada />} />}
      </Secao>

      <Dialog open={!!baixa} onClose={() => setBaixa(null)} fullWidth maxWidth="xs">
        <DialogTitle>{pagar ? 'Pagar conta' : 'Receber conta'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField label="Lançamento" value={`${baixa?.descricao} · ${brl(baixa?.valor_final || 0)}`} disabled />
            <TextField type="date" label={pagar ? 'Data do pagamento' : 'Data do recebimento'} value={baixa?.pago_em || ''} onChange={(e) => setBaixa({ ...baixa, pago_em: e.target.value })}
              slotProps={{ inputLabel: { shrink: true } }} helperText={pagar && baixa?.forma === 'Dinheiro' ? 'Pago hoje em dinheiro, o valor sai do caixa aberto.' : ' '} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2.5 }}>
          <Button onClick={() => setBaixa(null)}>Cancelar</Button>
          <Button variant="contained" onClick={baixar} sx={{ bgcolor: COR.verde }}>{pagar ? 'Confirmar pagamento' : 'Confirmar recebimento'}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
