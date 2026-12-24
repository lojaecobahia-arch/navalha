import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, LinearProgress, MenuItem, Stack, Switch, Table, TableBody,
  TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import RestartAlt from '@mui/icons-material/RestartAlt';
import Add from '@mui/icons-material/Add';
import { api, alertaErro, brl, confirmar, dataBR, toast } from '../api';
import { recarregarPlano } from '../plano';
import { lerDinheiro } from '../financeiro';

const ST: Record<string, 'success' | 'warning' | 'error' | 'default'> = { ativa: 'success', suspensa: 'warning', cancelada: 'default', paga: 'success', pendente: 'warning', atrasada: 'error' };
const PLANO: Record<string, string> = { start: 'Start', essential: 'Essential', full: 'Full' };
const VAZIA = { nome: '', razao: '', cnpj: '', responsavel: '', email: '', telefone: '', cidade: '', plano: 'start', ciclo: 'mensal', status: 'ativa', assinantes: 0, cartao: '', observacao: '' };

function Kpi({ t, v, s }: { t: string; v: string; s?: string }) {
  return <Card sx={{ p: 2.5, height: '100%' }}><Typography fontSize={13} color="text.secondary" fontWeight={600}>{t}</Typography><Typography fontSize={28} fontWeight={800}>{v}</Typography>{s && <Typography fontSize={13} color="text.secondary">{s}</Typography>}</Card>;
}

function FormEmpresa({ inicial, onClose, onSalvo }: { inicial: any; onClose: () => void; onSalvo: (id?: number) => void }) {
  const [e, setE] = useState<any>(inicial);
  const campo = (k: string, l: string, md = 6, extra: any = {}) => (
    <Grid size={{ xs: 12, md }}><TextField fullWidth label={l} value={e[k] ?? ''} onChange={(x) => setE({ ...e, [k]: x.target.value })} {...extra} /></Grid>
  );
  const salvar = async () => {
    try {
      if (e.id) { await api.put(`/plataforma/empresas/${e.id}`, e); onSalvo(e.id); }
      else { const r = await api.post('/plataforma/empresas', e); onSalvo(r.data.id); }
      toast('Barbearia salva');
    } catch (er) { alertaErro(er); }
  };
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{e.id ? 'Editar barbearia' : 'Nova barbearia cliente'}</DialogTitle>
      <DialogContent>
        <Grid container spacing={2} mt={0.5}>
          {campo('nome', 'Nome fantasia *')}{campo('razao', 'Razão social')}
          {campo('cnpj', 'CNPJ', 4)}{campo('responsavel', 'Responsável', 4)}{campo('cidade', 'Cidade/UF', 4)}
          {campo('email', 'E-mail', 6)}{campo('telefone', 'Telefone', 6)}
          <Grid size={{ xs: 12, md: 3 }}><TextField select fullWidth label="Plano" value={e.plano} onChange={(x) => setE({ ...e, plano: x.target.value })}>
            {Object.entries(PLANO).map(([k, n]) => <MenuItem key={k} value={k}>Navalha {n}</MenuItem>)}</TextField></Grid>
          <Grid size={{ xs: 12, md: 3 }}><TextField select fullWidth label="Ciclo" value={e.ciclo} onChange={(x) => setE({ ...e, ciclo: x.target.value })}>
            <MenuItem value="mensal">Mensal</MenuItem><MenuItem value="anual">Anual</MenuItem></TextField></Grid>
          <Grid size={{ xs: 12, md: 3 }}><TextField select fullWidth label="Status" value={e.status} onChange={(x) => setE({ ...e, status: x.target.value })}>
            <MenuItem value="ativa">Ativa</MenuItem><MenuItem value="suspensa">Suspensa (tudo travado)</MenuItem><MenuItem value="cancelada">Cancelada</MenuItem></TextField></Grid>
          {!e.local && campo('assinantes', 'Assinantes dela', 3, { type: 'number' })}
          {campo('cartao', 'Cartão de cobrança (ex.: Visa •••• 1234)')}
          {campo('observacao', 'Observação interna')}
        </Grid>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Cancelar</Button><Button variant="contained" onClick={salvar}>Salvar</Button></DialogActions>
    </Dialog>
  );
}

/** Barbearias que chegaram por indicação: o criador marca quando assinaram (libera o crédito de quem indicou) ou se desistiram. */
function IndicacoesRecebidas() {
  const [l, setL] = useState<any[]>([]);
  const carregar = () => api.get('/indicacoes/plataforma').then((x) => setL(x.data)).catch(alertaErro);
  useEffect(() => { carregar(); }, []);
  const mudar = async (i: any, status: string) => {
    let pago_em: string | undefined;
    if (status === 'assinou') {
      const v = window.prompt('Data do primeiro pagamento (dd/mm/aaaa):', new Date().toLocaleDateString('pt-BR'));
      if (!v) return;
      const [dd, mm, aa] = v.split('/');
      pago_em = `${aa}-${mm?.padStart(2, '0')}-${dd?.padStart(2, '0')}`;
    } else if (!(await confirmar('Marcar como não assinou?', 'O crédito desta indicação não será liberado.'))) return;
    try { await api.post(`/indicacoes/plataforma/${i.id}/status`, { status, pago_em }); toast('Indicação atualizada'); carregar(); } catch (e) { alertaErro(e); }
  };
  const abertas = l.filter((i) => i.status === 'interessado' || i.status === 'assinou');
  if (!abertas.length) return null;
  return (
    <Card sx={{ p: 3, mb: 3 }}>
      <Typography fontWeight={700} fontSize={18}>Indicações para acompanhar</Typography>
      <Typography color="text.secondary" fontSize={14} mb={1.5}>Barbearias que chegaram pelo link de um cliente. Ao marcar que assinou, o crédito de quem indicou libera depois do prazo.</Typography>
      {abertas.map((i) => (
        <Stack key={i.id} direction={{ xs: 'column', md: 'row' }} alignItems={{ md: 'center' }} spacing={2} sx={{ py: 1.2, borderBottom: '1px solid #F4F1EE' }}>
          <Box flex={1}>
            <Typography fontWeight={700}>{i.barbearia} <Typography component="span" color="text.secondary" fontSize={13}>· {i.oferta.replace('-', ' ')} · indicada por {i.indicou}</Typography></Typography>
            <Typography fontSize={13} color="text.secondary">{[i.responsavel, i.telefone, i.cidade].filter(Boolean).join(' · ')} · chegou em {dataBR(i.criado_em.slice(0, 10))}
              {i.status === 'assinou' && ` · pagou em ${dataBR(i.pago_em)}, crédito de ${brl(i.credito)} libera em ${dataBR(i.libera_em)}`}</Typography>
          </Box>
          {i.status === 'interessado' && <Button size="small" variant="contained" onClick={() => mudar(i, 'assinou')}>Assinou</Button>}
          <Button size="small" color="inherit" onClick={() => mudar(i, 'cancelou')}>Não assinou</Button>
        </Stack>
      ))}
    </Card>
  );
}

export function PlataformaPainel() {
  const nav = useNavigate();
  const [r, setR] = useState<any>(null);
  const [lista, setLista] = useState<any[]>([]);
  const [nova, setNova] = useState(false);
  const [busca, setBusca] = useState('');
  const carregar = () => {
    api.get('/plataforma/resumo').then((x) => setR(x.data)).catch(alertaErro);
    api.get('/plataforma/empresas').then((x) => setLista(x.data)).catch(alertaErro);
  };
  useEffect(() => { carregar(); }, []);
  const resolver = async (s: any, aprovar: boolean) => {
    try { await api.put(`/plataforma/solicitacoes/${s.id}`, { aprovar }); toast(aprovar ? 'Pedido aprovado' : 'Pedido recusado'); carregar(); recarregarPlano(); } catch (e) { alertaErro(e); }
  };
  if (!r) return <LinearProgress />;
  const filtrada = lista.filter((e) => !busca || `${e.nome} ${e.responsavel} ${e.cidade}`.toLowerCase().includes(busca.toLowerCase()));
  return (
    <Box>
      <Typography variant="h4" fontWeight={800}>Painel do criador</Typography>
      <Typography color="text.secondary" mb={3}>As barbearias que usam o Navalha, o plano de cada uma, o que está ligado e as cobranças. Só você vê esta área.</Typography>
      <Grid container spacing={2} mb={3}>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Barbearias" v={String(r.empresas)} s={`${r.ativas} ativas`} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Receita recorrente (MRR)" v={brl(r.mrr)} s="planos das barbearias ativas" /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Faturas em aberto" v={String(r.atrasadas.n)} s={brl(r.atrasadas.v)} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Por plano" v={r.por_plano.map((p: any) => p.n).join(' · ')} s={r.por_plano.map((p: any) => p.plano.replace('Navalha ', '')).join(' · ')} /></Grid>
      </Grid>
      <IndicacoesRecebidas />
      {r.solicitacoes.length > 0 && (
        <Card sx={{ p: 3, mb: 3 }}>
          <Typography fontWeight={700} fontSize={18} mb={1.5}>Pedidos esperando você</Typography>
          {r.solicitacoes.map((s: any) => (
            <Stack key={s.id} direction="row" alignItems="center" spacing={2} sx={{ py: 1.2, borderBottom: '1px solid #F4F1EE' }}>
              <Box flex={1}><Typography fontWeight={600}>{s.empresa}</Typography>
                <Typography color="text.secondary" fontSize={14}>{s.tipo === 'plano' ? `Quer o plano ${PLANO[s.plano]} (${s.ciclo})` : `Quer o add-on ${s.addon}`} · {dataBR(s.criado_em.slice(0, 10))}</Typography></Box>
              <Button color="error" onClick={() => resolver(s, false)}>Recusar</Button>
              <Button variant="contained" onClick={() => resolver(s, true)}>Aprovar e cobrar</Button>
            </Stack>
          ))}
        </Card>
      )}
      <Card sx={{ p: 3 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography fontWeight={700} fontSize={18}>Barbearias clientes</Typography>
          <Stack direction="row" spacing={1.5}>
            <TextField size="small" placeholder="Pesquise..." value={busca} onChange={(e) => setBusca(e.target.value)} />
            <Button variant="contained" startIcon={<Add />} onClick={() => setNova(true)}>Nova barbearia</Button>
          </Stack>
        </Stack>
        <Table>
          <TableHead><TableRow>{['Barbearia', 'Responsável', 'Plano', 'Assinantes', 'Status', 'Faturas', ''].map((c) => <TableCell key={c} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {filtrada.map((e) => (
              <TableRow key={e.id} hover sx={{ cursor: 'pointer' }} onClick={() => nav(`/plataforma/empresas/${e.id}`)}>
                <TableCell><Typography fontWeight={600}>{e.nome}</Typography><Typography fontSize={13} color="text.secondary">{e.cidade}{e.local ? ' · esta instalação' : ''}</Typography></TableCell>
                <TableCell>{e.responsavel}<Typography fontSize={13} color="text.secondary">{e.email}</Typography></TableCell>
                <TableCell>{PLANO[e.plano]} · {e.ciclo}</TableCell>
                <TableCell>{e.assinantes}</TableCell>
                <TableCell><Chip size="small" label={e.status} color={ST[e.status]} variant="outlined" /></TableCell>
                <TableCell>{e.em_aberto ? <Chip size="small" label={`${e.em_aberto} em aberto`} color="error" variant="outlined" /> : 'Em dia'}</TableCell>
                <TableCell align="right"><Button size="small">Gerenciar</Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      {nova && <FormEmpresa inicial={VAZIA} onClose={() => setNova(false)} onSalvo={(id) => { setNova(false); nav(`/plataforma/empresas/${id}`); }} />}
    </Box>
  );
}

export function PlataformaEmpresa() {
  const { id } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState<any>(null);
  const [editar, setEditar] = useState(false);
  const [fat, setFat] = useState<any>(null);
  const carregar = () => api.get(`/plataforma/empresas/${id}`).then((r) => setD(r.data)).catch(alertaErro);
  useEffect(() => { carregar(); }, [id]);
  if (!d) return <LinearProgress />;
  const e = d.empresa;
  const depois = () => { carregar(); if (e.local) recarregarPlano(); };
  const mudar = async (chave: string, ativo: boolean | null) => {
    try { await api.put(`/plataforma/empresas/${e.id}/modulos`, { chave, ativo }); depois(); } catch (er) { alertaErro(er); }
  };
  const statusFatura = async (f: any, status: string) => {
    try { await api.put(`/plataforma/faturas/${f.id}`, { status }); toast('Fatura atualizada'); depois(); } catch (er) { alertaErro(er); }
  };
  const excluir = async () => {
    if (!(await confirmar(`Excluir ${e.nome}?`, 'Some a barbearia, as faturas e os módulos dela. Não dá para desfazer.'))) return;
    try { await api.delete(`/plataforma/empresas/${e.id}`); nav('/plataforma'); } catch (er) { alertaErro(er); }
  };
  const lancar = async () => {
    try { await api.post(`/plataforma/empresas/${e.id}/faturas`, { ...fat, valor: fat.valor ? lerDinheiro(fat.valor) : '' }); setFat(null); toast('Fatura lançada'); depois(); } catch (er) { alertaErro(er); }
  };
  const plano = d.planos.find((p: any) => p.chave === e.plano);
  const linhaModulo = (m: any, chave: string, doPlano: boolean | null) => (
    <TableRow key={chave}>
      <TableCell><Typography fontWeight={600}>{m.nome}</Typography><Typography fontSize={13} color="text.secondary">{m.descricao}</Typography></TableCell>
      <TableCell>{doPlano === null ? <Chip size="small" label={`Add-on · ${brl(m.preco)}`} variant="outlined" /> : doPlano ? <Chip size="small" label="no plano" color="primary" variant="outlined" /> : <Chip size="small" label={`plano ${PLANO[m.plano]}`} variant="outlined" />}
        {m.em_breve && <Chip size="small" label="em breve" color="warning" variant="outlined" sx={{ ml: 0.5 }} />}</TableCell>
      <TableCell>{m.excecao !== null && <Chip size="small" label={m.excecao ? 'ligado por você' : 'desligado por você'} color={m.excecao ? 'success' : 'error'} />}</TableCell>
      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
        {m.excecao !== null && <Tooltip title="Voltar ao que o plano define"><IconButton size="small" onClick={() => mudar(chave, null)}><RestartAlt fontSize="small" /></IconButton></Tooltip>}
        <Switch checked={!!(m.excecao ?? (doPlano ?? false))} disabled={!!m.em_breve} onChange={(x) => mudar(chave, x.target.checked)} />
      </TableCell>
    </TableRow>
  );
  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={3}>
        <Box>
          <Typography variant="h4" fontWeight={800}>{e.nome} <Chip label={e.status} color={ST[e.status]} sx={{ verticalAlign: 'middle' }} /></Typography>
          <Typography color="text.secondary">{e.razao} · {e.cidade} · {e.responsavel} · {e.email} · {e.telefone}</Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          {!e.local && <Button color="error" onClick={excluir}>Excluir</Button>}
          <Button variant="outlined" onClick={() => setEditar(true)}>Editar dados e plano</Button>
        </Stack>
      </Stack>
      {e.local === 1 && <Alert severity="info" sx={{ mb: 3 }}>Esta é a barbearia desta instalação. O que você mudar aqui aparece na hora em Minha Empresa › Meu Plano e trava ou libera o menu dela. Para conferir, use “Ver como a barbearia vê” no seu nome, no canto de cima.</Alert>}
      {e.status !== 'ativa' && <Alert severity="warning" sx={{ mb: 3 }}>Barbearia {e.status}: todos os módulos ficam travados até voltar para ativa.</Alert>}
      <Grid container spacing={2} mb={3}>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Plano" v={PLANO[e.plano]} s={`${e.ciclo} · ${brl(e.ciclo === 'anual' ? plano.anual / 12 : plano.mensal)}/mês`} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Assinantes" v={String(e.assinantes)} s={`limite ${plano.assinantes ?? 'ilimitado'}`} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Módulos ativos" v={`${d.modulos.filter((m: any) => m.ativo).length} de ${d.modulos.length}`} s={`${d.addons.filter((a: any) => a.ativo).length} add-ons`} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Cliente desde" v={dataBR(e.criado_em.slice(0, 10))} s={e.cartao || 'sem cartão'} /></Grid>
      </Grid>
      <Card sx={{ p: 3, mb: 3 }}>
        <Typography fontWeight={700} fontSize={18}>Módulos</Typography>
        <Typography color="text.secondary" fontSize={14} mb={1}>O plano define o padrão. Ligue um módulo de plano acima como cortesia ou teste, ou desligue algum só para esta barbearia.</Typography>
        <Table size="small"><TableBody>{d.modulos.map((m: any) => linhaModulo(m, m.chave, m.do_plano))}</TableBody></Table>
      </Card>
      <Card sx={{ p: 3, mb: 3 }}>
        <Typography fontWeight={700} fontSize={18} mb={1}>Add-ons</Typography>
        <Table size="small"><TableBody>{d.addons.map((a: any) => linhaModulo(a, `addon:${a.chave}`, null))}</TableBody></Table>
      </Card>
      <Card sx={{ p: 3 }}>
        <Stack direction="row" justifyContent="space-between" mb={1}>
          <Typography fontWeight={700} fontSize={18}>Faturas</Typography>
          <Button variant="contained" startIcon={<Add />} onClick={() => setFat({ descricao: '', valor: '', vencimento: new Date().toISOString().slice(0, 10) })}>Lançar fatura</Button>
        </Stack>
        <Table>
          <TableHead><TableRow>{['Fatura', 'Vencimento', 'Origem', 'Valor', 'Status', ''].map((c) => <TableCell key={c} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {d.faturas.map((f: any) => (
              <TableRow key={f.id}>
                <TableCell>{f.descricao}</TableCell><TableCell>{dataBR(f.vencimento)}</TableCell><TableCell>{f.origem}</TableCell><TableCell>{brl(f.valor)}</TableCell>
                <TableCell><Chip size="small" label={f.status} color={ST[f.status]} variant="outlined" />{f.pago_em && <Typography fontSize={12} color="text.secondary">paga em {dataBR(f.pago_em)}</Typography>}</TableCell>
                <TableCell align="right">
                  {f.status !== 'paga' && <Button size="small" onClick={() => statusFatura(f, 'paga')}>Marcar paga</Button>}
                  {f.status === 'paga' && <Button size="small" color="inherit" onClick={() => statusFatura(f, 'pendente')}>Desfazer</Button>}
                  {f.status !== 'cancelada' && f.status !== 'paga' && <Button size="small" color="error" onClick={() => statusFatura(f, 'cancelada')}>Cancelar</Button>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      {editar && <FormEmpresa inicial={e} onClose={() => setEditar(false)} onSalvo={() => { setEditar(false); depois(); }} />}
      {fat && (
        <Dialog open onClose={() => setFat(null)} maxWidth="xs" fullWidth>
          <DialogTitle>Lançar fatura</DialogTitle>
          <DialogContent>
            <Stack spacing={2} mt={1}>
              <TextField label="Descrição" placeholder={`${plano.nome} ${e.ciclo === 'anual' ? 'Anual' : 'Mensal'}`} value={fat.descricao} onChange={(x) => setFat({ ...fat, descricao: x.target.value })} />
              <TextField label="Valor" placeholder={brl(e.ciclo === 'anual' ? plano.anual / 12 : plano.mensal)} helperText="Em branco usa o valor do plano." value={fat.valor}
                onChange={(x) => setFat({ ...fat, valor: brl(lerDinheiro(x.target.value)) })} />
              <TextField type="date" label="Vencimento" value={fat.vencimento} onChange={(x) => setFat({ ...fat, vencimento: x.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
            </Stack>
          </DialogContent>
          <DialogActions><Button onClick={() => setFat(null)}>Cancelar</Button><Button variant="contained" onClick={lancar}>Lançar</Button></DialogActions>
        </Dialog>
      )}
    </Box>
  );
}
