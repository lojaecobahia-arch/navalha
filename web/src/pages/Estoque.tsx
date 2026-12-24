import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Autocomplete, Box, Button, Card, Dialog, DialogContent, DialogTitle, Divider, Grid, IconButton, MenuItem, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import CheckBox from '@mui/icons-material/CheckBox';
import Close from '@mui/icons-material/Close';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditNote from '@mui/icons-material/EditNote';
import Secao from '../components/Secao';
import { BotaoFiltrar, BotaoNovo, botaoQuadrado, COR, dataHoraBR, Opcoes, RodapeForm, TabelaRegistros } from '../components/Fin';
import { api, alertaErro, brl, toast } from '../api';
import { lerDinheiro } from '../financeiro';
import { useAppSelector } from '../store';

const TIPO: Record<string, string> = { entrada: 'ENTRADA', saida: 'SAIDA' };

function useFiliais() {
  const [filiais, setFiliais] = useState<any[]>([]);
  useEffect(() => { api.get('/cadastros/filiais').then((r) => setFiliais(r.data)).catch(alertaErro); }, []);
  return filiais;
}

// ───────────────────────────── Entrada e saída ─────────────────────────────
export default function EntradaSaida() {
  const nav = useNavigate();
  const [linhas, setLinhas] = useState<any[]>([]);
  const carregar = useCallback(() => { api.get('/estoque/movimentos').then((r) => setLinhas(r.data)).catch(alertaErro); }, []);
  useEffect(() => { carregar(); }, [carregar]);
  return (
    <Secao titulo="Registros Ativos" sub="Estoques do sistema.">
      <Box mb={3}><BotaoNovo onClick={() => nav('/gestao/estoque/novo')} /></Box>
      <Divider sx={{ mb: 3 }} />
      <TabelaRegistros
        nomeCsv="entrada-e-saida.csv" carregar={carregar} linhas={linhas}
        colunas={[
          { titulo: 'ID', valor: (m) => m.id, largura: 100 },
          { titulo: 'Nome', valor: (m) => m.nome },
          { titulo: 'Filial', valor: (m) => m.filial },
          { titulo: 'Tipo', valor: (m) => TIPO[m.tipo] },
          { titulo: 'Quantidade', valor: (m) => m.quantidade },
          { titulo: 'Criado em', valor: (m) => dataHoraBR(m.criado_em.replace(' ', 'T')) },
          { titulo: 'Atualizado em', valor: (m) => dataHoraBR(m.atualizado_em.replace(' ', 'T')) },
        ]}
        opcoes={(m) => <Opcoes ver={() => nav(`/gestao/estoque/ver/${m.id}`)} />}
      />
    </Secao>
  );
}

// ───────────────────────────── Novo lançamento (vários produtos) ─────────────────────────────
const ITEM = { produto: null as any, quantidade: '', tipo: '', filial_id: '' as any, custo: 0, observacao: '' };

export function NovoMovimentoEstoque() {
  const nav = useNavigate();
  const filiais = useFiliais();
  const [produtos, setProdutos] = useState<any[]>([]);
  const [it, setIt] = useState<any>(ITEM);
  const [erros, setErros] = useState<Record<string, boolean>>({});
  const [itens, setItens] = useState<any[]>([]);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => { api.get('/cadastros/produtos').then((r) => setProdutos(r.data)).catch(alertaErro); }, []);

  const set = (k: string, v: any) => { setIt((x: any) => ({ ...x, [k]: v })); setErros((e) => ({ ...e, [k]: false })); };
  const obrig = (k: string) => (erros[k] ? { error: true, helperText: 'Campo obrigatório' } : {});
  const adicionar = () => {
    const faltam = Object.fromEntries(['produto', 'quantidade', 'tipo', 'filial_id'].filter((k) => !it[k]).map((k) => [k, true]));
    setErros(faltam);
    if (Object.keys(faltam).length) return;
    const q = Number(it.quantidade);
    if (!Number.isInteger(q) || q <= 0) return alertaErro(new Error('A quantidade deve ser um número inteiro maior que zero.'));
    if (it.produto.filial_id !== Number(it.filial_id)) return alertaErro(new Error(`${it.produto.nome} é de outra filial.`));
    setItens([...itens, { ...it, chave: Date.now() }]);
    setIt({ ...ITEM, tipo: it.tipo, filial_id: it.filial_id });
  };
  const enviar = async () => {
    if (!itens.length) return alertaErro(new Error('Adicione ao menos um produto.'));
    setEnviando(true);
    try {
      await api.post('/estoque/movimentos', { itens: itens.map((x) => ({
        produto_id: x.produto.id, quantidade: Number(x.quantidade), tipo: x.tipo, filial_id: Number(x.filial_id), custo_unit: x.custo || null, observacao: x.observacao,
      })) });
      toast('Estoque atualizado');
      nav('/gestao/estoque');
    } catch (e) { alertaErro(e); } finally { setEnviando(false); }
  };

  return (
    <Box>
      <Secao titulo="Dados" sub="Preencha todos os campos obrigatórios.">
        <Grid container spacing={3.5}>
          <Grid size={{ xs: 12, md: 3 }}>
            <Autocomplete options={produtos} value={it.produto} getOptionLabel={(p) => p.nome} isOptionEqualToValue={(a, b) => a.id === b.id}
              onChange={(_, v) => { set('produto', v); if (v) { set('filial_id', v.filial_id); if (v.custo) set('custo', v.custo); } }}
              renderInput={(p) => <TextField {...p} label="Produto *" {...obrig('produto')} />} />
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <TextField fullWidth label="Quantidade *" value={it.quantidade} onChange={(e) => set('quantidade', e.target.value.replace(/\D/g, ''))} {...obrig('quantidade')} />
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <TextField select fullWidth label="Tipo *" value={it.tipo} onChange={(e) => set('tipo', e.target.value)} {...obrig('tipo')}>
              <MenuItem value="entrada">Entrada</MenuItem><MenuItem value="saida">Saída</MenuItem>
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <TextField select fullWidth label="Filial *" value={it.filial_id} onChange={(e) => set('filial_id', e.target.value)} {...obrig('filial_id')}>
              {filiais.map((f) => <MenuItem key={f.id} value={f.id}>{f.nome}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField fullWidth label="Valor de custo unitário" value={it.custo ? brl(it.custo) : ''} onChange={(e) => set('custo', lerDinheiro(e.target.value))} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}><TextField fullWidth label="Observação" value={it.observacao} onChange={(e) => set('observacao', e.target.value)} /></Grid>
          <Grid size={12} sx={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button variant="contained" startIcon={<CheckBox />} onClick={adicionar} sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc }, px: 2.5, py: 1.2 }}>Adicionar</Button>
          </Grid>
        </Grid>
      </Secao>

      <Secao titulo="Produtos adicionados">
        {!itens.length ? (
          <Typography align="center" sx={{ color: COR.texto, fontFamily: 'Fraunces, Georgia, serif', fontSize: 22, fontWeight: 500 }}>Nenhum produto adicionado!</Typography>
        ) : (
          <Table size="small">
            <TableHead><TableRow>{['Produto', 'Quantidade', 'Tipo', 'Filial', 'Custo unitário', 'Observação', ''].map((h) => <TableCell key={h} sx={{ fontWeight: 600 }}>{h}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {itens.map((x) => (
                <TableRow key={x.chave}>
                  <TableCell>{x.produto.nome}</TableCell>
                  <TableCell>{x.quantidade}</TableCell>
                  <TableCell>{x.tipo === 'entrada' ? 'Entrada' : 'Saída'}</TableCell>
                  <TableCell>{filiais.find((f) => f.id === Number(x.filial_id))?.nome}</TableCell>
                  <TableCell>{x.custo ? brl(x.custo) : '—'}</TableCell>
                  <TableCell>{x.observacao || '—'}</TableCell>
                  <TableCell align="right"><IconButton size="small" onClick={() => setItens(itens.filter((y) => y !== x))}><DeleteOutline sx={{ color: COR.rosa }} /></IconButton></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Secao>
      <RodapeForm voltar={() => nav('/gestao/estoque')} enviando={enviando} onEnviar={enviar} />
    </Box>
  );
}

/** Visualização de um lançamento (somente leitura). */
export function VerMovimentoEstoque() {
  const nav = useNavigate();
  const { id } = useParams();
  const [m, setM] = useState<any>(null);
  useEffect(() => { api.get(`/estoque/movimentos/${id}`).then((r) => setM(r.data)).catch(alertaErro); }, [id]);
  const ro = (label: string, valor: any, md = 3) => (
    <Grid size={{ xs: 12, md }}><TextField fullWidth disabled label={label} value={valor ?? ''} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
  );
  return (
    <Box>
      <Secao titulo="Dados" sub="Preencha todos os campos obrigatórios.">
        {m && (
          <Grid container spacing={3.5}>
            {ro('Produto *', m.nome)}{ro('Quantidade *', m.quantidade)}{ro('Tipo *', m.tipo === 'entrada' ? 'Entrada' : 'Saída')}{ro('Filial *', m.filial)}
            {ro('Valor de custo unitário *', m.custo_unit != null ? brl(m.custo_unit) : 'Não informado', 6)}{ro('Observação *', m.observacao || 'Não informado', 6)}
          </Grid>
        )}
      </Secao>
      <Card sx={{ p: 3.5 }}>
        <Button variant="contained" size="large" onClick={() => nav('/gestao/estoque')} sx={{ bgcolor: COR.rosa, '&:hover': { bgcolor: COR.rosaEsc }, px: 3, py: 1.3, fontSize: 17 }}>← Voltar</Button>
      </Card>
    </Box>
  );
}

// ───────────────────────────── Estoque atual ─────────────────────────────
export function EstoqueAtual() {
  const filialPadrao = useAppSelector((s) => s.ui.filial);
  const filiais = useFiliais();
  const [f, setF] = useState<{ filial: any; status: string }>({ filial: filialPadrao || '', status: '' });
  const [linhas, setLinhas] = useState<any[]>([]);
  const [edit, setEdit] = useState<any | null>(null);
  const carregar = useCallback((filtro = f) => {
    api.get('/estoque/atual', { params: { filial: filtro.filial || undefined, status: filtro.status || undefined } }).then((r) => setLinhas(r.data)).catch(alertaErro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const salvar = async () => {
    try { await api.patch(`/estoque/atual/${edit.id}`, { estoque_atual: Number(edit.valor) }); toast('Estoque atualizado'); setEdit(null); carregar(f); } catch (e) { alertaErro(e); }
  };
  return (
    <Secao titulo="Registros Ativos" sub="Estoques do sistema.">
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="center" mb={3}>
        <TextField select label="Filial" value={f.filial} onChange={(e) => setF({ ...f, filial: e.target.value })} sx={{ width: { xs: '100%', md: 260 } }}>
          <MenuItem value="">Todas</MenuItem>
          {filiais.map((x) => <MenuItem key={x.id} value={x.id}>{x.nome}</MenuItem>)}
        </TextField>
        <TextField select label="Status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} sx={{ width: { xs: '100%', md: 260 } }}
          slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}>
          <MenuItem value="">Todos</MenuItem>
          <MenuItem value="acima">Maior que estoque mínimo</MenuItem>
          <MenuItem value="abaixo">Menor que estoque mínimo</MenuItem>
        </TextField>
        <Box sx={{ width: { xs: '100%', md: 160 } }}><BotaoFiltrar onClick={() => carregar(f)} /></Box>
      </Stack>
      <TabelaRegistros
        nomeCsv="estoque-atual.csv" carregar={() => carregar(f)} linhas={linhas}
        colunas={[
          { titulo: 'Produto', valor: (p) => p.produto },
          { titulo: 'Filial', valor: (p) => p.filial },
          { titulo: 'Quantidade atual', valor: (p) => p.estoque_atual,
            render: (p) => <Typography fontSize={14} color={p.estoque_atual < p.estoque_minimo ? COR.rosa : undefined}>{p.estoque_atual}</Typography> },
          { titulo: 'Quantidade mínima', valor: (p) => p.estoque_minimo },
          { titulo: 'Valor de estoque', valor: (p) => brl(p.valor_estoque) },
          { titulo: 'Potencial de venda', valor: (p) => brl(p.potencial) },
        ]}
        opcoes={(p) => (
          <Tooltip title="Alterar estoque atual">
            <IconButton onClick={() => setEdit({ id: p.id, valor: String(p.estoque_atual < 0 ? 0 : p.estoque_atual) })} sx={botaoQuadrado(COR.azul, COR.azulEsc)}><EditNote /></IconButton>
          </Tooltip>
        )}
      />
      <Dialog open={!!edit} onClose={() => setEdit(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 16 }}>
          Alterar estoque atual
          <IconButton size="small" onClick={() => setEdit(null)}><Close fontSize="small" /></IconButton>
        </DialogTitle>
        <Divider />
        <DialogContent>
          <TextField fullWidth autoFocus label="Estoque atual" value={edit?.valor ?? ''} onChange={(e) => setEdit({ ...edit, valor: e.target.value.replace(/\D/g, '') })} sx={{ mt: 1 }} />
          <Stack direction="row" justifyContent="flex-end" mt={3}>
            <Button variant="contained" startIcon={<CheckBox />} onClick={salvar} disabled={edit?.valor === ''}
              sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc } }}>Salvar</Button>
          </Stack>
        </DialogContent>
      </Dialog>
    </Secao>
  );
}
