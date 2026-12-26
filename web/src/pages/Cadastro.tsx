import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Button, ButtonGroup, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, MenuItem, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, TextField,
} from '@mui/material';
import AddBox from '@mui/icons-material/AddBox';
import EditNote from '@mui/icons-material/EditNote';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import KeyOutlined from '@mui/icons-material/KeyOutlined';
import Refresh from '@mui/icons-material/Refresh';
import Description from '@mui/icons-material/Description';
import Secao, { baixarCSV } from '../components/Secao';
import { api, alertaErro, brl, confirmar, dataBR, toast } from '../api';

type Campo = { k: string; t: string; tipo?: 'texto' | 'numero' | 'dinheiro' | 'data' | 'hora' | 'cor' | 'filial' | 'opcoes'; opcoes?: [string, string][]; lista?: boolean; obrig?: boolean };

const CFG: Record<string, { titulo: string; campos: Campo[] }> = {
  clientes: { titulo: 'Clientes', campos: [
    { k: 'nome', t: 'Nome', obrig: true, lista: true }, { k: 'telefone', t: 'Telefone', lista: true }, { k: 'email', t: 'E-mail', lista: true },
    { k: 'filial_id', t: 'Filial', tipo: 'filial', lista: true },
  ] },
  profissionais: { titulo: 'Profissionais', campos: [
    { k: 'nome', t: 'Nome', obrig: true, lista: true }, { k: 'filial_id', t: 'Filial', tipo: 'filial', obrig: true, lista: true },
    { k: 'cor', t: 'Cor na agenda', tipo: 'cor' },
    { k: 'inicio_expediente', t: 'Início do expediente', tipo: 'hora', lista: true }, { k: 'fim_expediente', t: 'Fim do expediente', tipo: 'hora', lista: true },
    { k: 'contrato_status', t: 'Contrato', tipo: 'opcoes', opcoes: [['pendente', 'Pendente'], ['valido', 'Válido']], lista: true },
    { k: 'contrato_vence', t: 'Contrato vence em', tipo: 'data', lista: true },
    { k: 'ativo', t: 'Situação', tipo: 'opcoes', opcoes: [['1', 'Ativo'], ['0', 'Inativo']], lista: true },
    { k: 'comissao_servico_pct', t: 'Comissão serviços (%)', tipo: 'numero' }, { k: 'comissao_produto_pct', t: 'Comissão produtos (%)', tipo: 'numero' },
  ] },
  servicos: { titulo: 'Serviços', campos: [
    { k: 'nome', t: 'Nome', obrig: true, lista: true }, { k: 'duracao_min', t: 'Duração (min)', tipo: 'numero', obrig: true, lista: true },
    { k: 'categoria', t: 'Categoria', lista: true },
    { k: 'preco', t: 'Preço', tipo: 'dinheiro', obrig: true, lista: true },
    { k: 'recompra_dias', t: 'Recompra em (dias)', tipo: 'numero' },
  ] },
  produtos: { titulo: 'Produtos', campos: [
    { k: 'nome', t: 'Nome', obrig: true, lista: true }, { k: 'filial_id', t: 'Filial', tipo: 'filial', obrig: true, lista: true },
    { k: 'categoria', t: 'Categoria', lista: true },
    { k: 'preco', t: 'Preço', tipo: 'dinheiro', lista: true }, { k: 'estoque_atual', t: 'Estoque atual', tipo: 'numero', lista: true },
    { k: 'estoque_minimo', t: 'Estoque mínimo', tipo: 'numero', lista: true },
    { k: 'custo', t: 'Valor de custo', tipo: 'dinheiro' }, { k: 'recompra_dias', t: 'Recompra em (dias)', tipo: 'numero' },
  ] },
  planos: { titulo: 'Planos', campos: [
    { k: 'nome', t: 'Nome', obrig: true, lista: true }, { k: 'valor', t: 'Valor mensal', tipo: 'dinheiro', obrig: true, lista: true },
    { k: 'filial_id', t: 'Filial', tipo: 'filial', lista: true }, { k: 'cor', t: 'Cor', tipo: 'cor' },
  ] },
  filiais: { titulo: 'Filiais', campos: [{ k: 'nome', t: 'Nome', obrig: true, lista: true }] },
};

/** Login do profissional: ele entra e vê só as próprias comissões e gorjetas. */
function AcessoProfissional({ prof, fechar }: { prof: any; fechar: () => void }) {
  const [atual, setAtual] = useState<string | null | undefined>(undefined);
  const [f, setF] = useState({ email: '', senha: '' });
  useEffect(() => { api.get(`/auth/profissionais/${prof.id}`).then((r) => { setAtual(r.data.email); setF({ email: r.data.email || '', senha: '' }); }).catch((e) => { alertaErro(e); fechar(); }); }, [prof.id]);
  const salvar = async () => {
    try { await api.put(`/auth/profissionais/${prof.id}`, f); toast('Acesso salvo'); fechar(); } catch (e) { alertaErro(e); }
  };
  const remover = async () => {
    if (!(await confirmar('Remover o acesso?', `${prof.nome} não vai mais conseguir entrar.`))) return;
    try { await api.delete(`/auth/profissionais/${prof.id}`); toast('Acesso removido'); fechar(); } catch (e) { alertaErro(e); }
  };
  if (atual === undefined) return null;
  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="xs">
      <DialogTitle>Acesso de {prof.nome}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} mt={1}>
          <span>Com este login, o profissional vê só as próprias comissões e gorjetas.</span>
          <TextField label="E-mail de login *" type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <TextField label={atual ? 'Nova senha' : 'Senha *'} type="password" autoComplete="new-password" value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })}
            helperText={atual ? 'Deixe em branco para manter a senha atual.' : 'Pelo menos 8 caracteres.'} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2.5 }}>{atual && <Button color="error" onClick={remover} sx={{ mr: 'auto' }}>Remover acesso</Button>}
        <Button onClick={fechar}>Cancelar</Button><Button variant="contained" onClick={salvar}>Salvar</Button></DialogActions>
    </Dialog>
  );
}

export default function Cadastro() {
  const { tabela = '' } = useParams();
  const cfg = CFG[tabela];
  const [lista, setLista] = useState<any[]>([]);
  const [filiais, setFiliais] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [acesso, setAcesso] = useState<any | null>(null);
  const [edit, setEdit] = useState<any | null>(null);

  const carregar = useCallback(() => {
    if (cfg) api.get(`/cadastros/${tabela}`).then((r) => setLista(r.data)).catch(alertaErro);
  }, [tabela, cfg]);
  useEffect(() => { setLista([]); setQ(''); carregar(); }, [carregar]);
  useEffect(() => { api.get('/cadastros/filiais').then((r) => setFiliais(r.data)).catch(() => {}); }, []);

  if (!cfg) return null;
  const cols = cfg.campos.filter((c) => c.lista);
  const fmt = (c: Campo, v: any) => {
    if (v == null || v === '') return '—';
    if (c.tipo === 'dinheiro') return brl(Number(v));
    if (c.tipo === 'data') return dataBR(v);
    if (c.tipo === 'filial') return filiais.find((f) => f.id === v)?.nome || v;
    if (c.tipo === 'opcoes') return c.opcoes!.find(([o]) => o === String(v))?.[1] || v;
    return v;
  };
  const vis = lista.filter((r) => JSON.stringify(r).toLowerCase().includes(q.toLowerCase()));

  const salvar = async () => {
    for (const c of cfg.campos) if (c.obrig && (edit[c.k] === undefined || edit[c.k] === '')) return alertaErro({ message: `Preencha: ${c.t}` });
    const body: any = {};
    for (const c of cfg.campos) if (edit[c.k] !== undefined) body[c.k] = ['numero', 'dinheiro', 'filial'].includes(c.tipo || '') && edit[c.k] !== '' ? Number(edit[c.k]) : c.k === 'ativo' ? Number(edit[c.k]) : edit[c.k];
    try {
      if (edit.id) await api.put(`/cadastros/${tabela}/${edit.id}`, body);
      else await api.post(`/cadastros/${tabela}`, body);
      toast('Salvo');
      setEdit(null);
      carregar();
    } catch (e) { alertaErro(e); }
  };
  const excluir = async (r: any) => {
    if (!(await confirmar('Excluir registro?', r.nome))) return;
    try { await api.delete(`/cadastros/${tabela}/${r.id}`); toast('Excluído'); carregar(); } catch (e) { alertaErro(e); }
  };

  return (
    <Secao titulo={cfg.titulo} sub={`${lista.length} registro(s)`}>
      <Button variant="contained" size="large" startIcon={<AddBox />} onClick={() => setEdit({})}>Novo</Button>
      <Divider sx={{ my: 3, borderStyle: 'dashed' }} />
      <Stack direction="row" justifyContent="flex-end" mb={2}>
        <TextField size="small" placeholder="Pesquise..." value={q} onChange={(e) => setQ(e.target.value)} sx={{ width: 280, flexShrink: 1, mr: 1 }} />
        <ButtonGroup variant="contained">
          <Button startIcon={<Description />} onClick={() => baixarCSV(`${tabela}.csv`, ['ID', ...cols.map((c) => c.t)], vis.map((r) => [r.id, ...cols.map((c) => fmt(c, r[c.k]))]))}>CSV</Button>
          <Button onClick={carregar}><Refresh /></Button>
        </ButtonGroup>
      </Stack>
      <Table sx={{ border: '1px solid #F0ECE7' }}>
        <TableHead><TableRow><TableCell>ID</TableCell>{cols.map((c) => <TableCell key={c.k}>{c.t}</TableCell>)}<TableCell>Opções</TableCell></TableRow></TableHead>
        <TableBody>
          {vis.map((r, i) => (
            <TableRow key={r.id} sx={{ bgcolor: i % 2 ? '#FCFBFA' : undefined }}>
              <TableCell>{r.id}</TableCell>
              {cols.map((c) => <TableCell key={c.k}>{fmt(c, r[c.k])}</TableCell>)}
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                <IconButton onClick={() => setEdit({ ...r })} sx={{ bgcolor: '#1FAF74', color: '#fff', borderRadius: 1.5, mr: 1, '&:hover': { bgcolor: '#17925F' } }}><EditNote /></IconButton>
                {tabela === 'profissionais' && <IconButton title="Acesso do profissional" aria-label={`Acesso de ${r.nome}`} onClick={() => setAcesso(r)} sx={{ bgcolor: 'primary.main', color: '#fff', borderRadius: 1.5, mr: 1, '&:hover': { bgcolor: 'primary.dark' } }}><KeyOutlined /></IconButton>}
                <IconButton onClick={() => excluir(r)} sx={{ bgcolor: '#B23A3A', color: '#fff', borderRadius: 1.5, '&:hover': { bgcolor: '#D43266' } }}><DeleteOutline /></IconButton>
              </TableCell>
            </TableRow>
          ))}
          {!vis.length && <TableRow><TableCell colSpan={cols.length + 2} align="center">Nenhum registro.</TableCell></TableRow>}
        </TableBody>
      </Table>

      {acesso && <AcessoProfissional prof={acesso} fechar={() => setAcesso(null)} />}
      <Dialog open={!!edit} onClose={() => setEdit(null)} fullWidth maxWidth="sm">
        <DialogTitle>{edit?.id ? 'Editar' : 'Novo'} · {cfg.titulo}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            {edit && cfg.campos.map((c) => {
              const v = edit[c.k] ?? '';
              const set = (x: any) => setEdit({ ...edit, [c.k]: x });
              const lbl = c.t + (c.obrig ? ' *' : '');
              if (c.tipo === 'filial') return <TextField key={c.k} select label={lbl} value={v} onChange={(e) => set(e.target.value)}>{filiais.map((f) => <MenuItem key={f.id} value={f.id}>{f.nome}</MenuItem>)}</TextField>;
              if (c.tipo === 'opcoes') return <TextField key={c.k} select label={lbl} value={String(v)} onChange={(e) => set(e.target.value)}>{c.opcoes!.map(([o, t]) => <MenuItem key={o} value={o}>{t}</MenuItem>)}</TextField>;
              const type = { numero: 'number', dinheiro: 'number', data: 'date', hora: 'time', cor: 'color' }[c.tipo as string] || 'text';
              return <TextField key={c.k} type={type} label={lbl} value={v} onChange={(e) => set(e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: c.tipo === 'dinheiro' ? { step: '0.01', min: 0 } : undefined }} />;
            })}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2.5 }}><Button onClick={() => setEdit(null)}>Cancelar</Button><Button variant="contained" onClick={salvar}>Salvar</Button></DialogActions>
      </Dialog>
    </Secao>
  );
}
