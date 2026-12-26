import { useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, Card, IconButton, Link, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import ArrowBack from '@mui/icons-material/ArrowBack';
import CheckBoxOutlined from '@mui/icons-material/CheckBoxOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import { api, alertaErro, brl, dataBR, toast } from '../api';
import Secao from '../components/Secao';
import { lerDinheiro, useFormasComanda } from '../financeiro';

const cent = (v: number) => Math.round(v * 100) / 100;
const bruto = (i: any) => cent(i.qtd * i.valor_unit);
const quando = (s: string) => `${dataBR(s.slice(0, 10))} ${s.slice(11, 16)}:00`;
type Descontos = Record<number, number>;

function Tabela({ cab, linhas }: { cab: string[]; linhas: (string | number)[][] }) {
  return (
    <TableContainer>
      <Table sx={{ '& th, & td': { border: '1px solid', borderColor: 'divider' }, '& th': { textTransform: 'none', letterSpacing: 0, fontSize: 15, fontWeight: 600, color: 'text.primary', bgcolor: 'transparent' }, '& tbody tr': { bgcolor: 'action.hover' } }}>
        <TableHead><TableRow>{cab.map((c) => <TableCell key={c}>{c}</TableCell>)}</TableRow></TableHead>
        <TableBody>{linhas.map((l, i) => <TableRow key={i}>{l.map((v, j) => <TableCell key={j}>{v}</TableCell>)}</TableRow>)}</TableBody>
      </Table>
    </TableContainer>
  );
}

const Vazio = ({ texto }: { texto: string }) => <Typography variant="h6" textAlign="center" color="text.secondary" py={3}>{texto}</Typography>;

/** Itens de um tipo (serviço ou produto) com o desconto dado em cada um. */
function Itens({ varios, rotulo, itens, desc, setDesc }: { varios: boolean; rotulo: string; itens: any[]; desc: Descontos; setDesc: (d: Descontos) => void }) {
  const [item, setItem] = useState<number | ''>('');
  const [valor, setValor] = useState(0);
  const sel = itens.find((i) => i.id === item);
  const passou = !!sel && valor > bruto(sel);
  const nome = (i: any) => `${i.descricao} - Item ${i.id}`;
  return (
    <>
      <Tabela cab={[...(varios ? ['Cliente'] : []), 'Profissional', rotulo, 'Valor']} linhas={itens.map((i) => [...(varios ? [i.cliente || '—'] : []), i.profissional || '—', `${i.qtd > 1 ? `${i.qtd}× ` : ''}${i.descricao}`, brl(bruto(i))])} />
      <Typography fontWeight={600} mt={4} mb={2}>Descontos</Typography>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="flex-start" mb={3}>
        <TextField select fullWidth label={rotulo} value={item} onChange={(e) => { const id = Number(e.target.value); setItem(id); setValor(desc[id] || 0); }}>
          {itens.map((i) => <MenuItem key={i.id} value={i.id}>{nome(i)}</MenuItem>)}
        </TextField>
        <TextField fullWidth label="Desconto" value={brl(valor)} onChange={(e) => setValor(lerDinheiro(e.target.value))} inputProps={{ inputMode: 'numeric' }}
          error={passou} helperText={passou ? 'Maior que o valor do item' : undefined} />
        <Tooltip title="Aplicar desconto"><span>
          <Button variant="contained" color="success" aria-label="Aplicar desconto" disabled={!sel || passou || valor === (desc[sel.id] || 0)}
            onClick={() => { setDesc({ ...desc, [sel.id]: valor }); setItem(''); setValor(0); }} sx={{ minWidth: 56, height: 56 }}><Add /></Button>
        </span></Tooltip>
      </Stack>
      <Tabela cab={[rotulo, 'Valor com desconto']} linhas={itens.map((i) => [nome(i), brl(bruto(i) - (desc[i.id] || 0))])} />
    </>
  );
}

export default function FecharComanda() {
  const { id } = useParams();
  const nav = useNavigate();
  const formas = useFormasComanda();
  const [c, setC] = useState<any>(null);
  const [caixa, setCaixa] = useState<any>(undefined);
  const [caixaId, setCaixaId] = useState<number | ''>('');
  const [desc, setDesc] = useState<Descontos>({});
  // valor null = ainda não digitado: a linha mostra o que falta pagar
  const [pags, setPags] = useState<{ k: number; forma: string; valor: number | null }[]>([{ k: 0, forma: '', valor: null }]);
  const [gor, setGor] = useState<{ valor: number; forma: string; prof: number | '' }>({ valor: 0, forma: '', prof: '' });
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api.get(`/comandas/${id}`).then(async ({ data }) => {
      const cx = (await api.get('/caixa/atual', { params: { filial: data.filial_id } })).data.caixa;
      setC(data); setCaixa(cx); setCaixaId(cx?.id ?? '');
    }).catch((e) => { alertaErro(e); nav('/caixa/comandas'); });
  }, [id, nav]);

  if (!c) return null;
  const voltar = () => nav(`/caixa/comandas?id=${c.id}`);
  if (c.status !== 'aberta') return <Alert severity="info" action={<Button color="inherit" onClick={voltar}>Ver comanda</Button>}>Esta comanda já foi fechada.</Alert>;

  const servicos = c.itens.filter((i: any) => i.tipo === 'servico'), produtos = c.itens.filter((i: any) => i.tipo === 'produto');
  const soma = (l: any[], f: (i: any) => number) => cent(l.reduce((s, i) => s + f(i), 0));
  const tServ = soma(servicos, bruto), dServ = soma(servicos, (i) => desc[i.id] || 0), tProd = soma(produtos, bruto), dProd = soma(produtos, (i) => desc[i.id] || 0);
  const total = cent(tServ - dServ + tProd - dProd);

  // Uma linha por cliente atendido, cada um só com os serviços dele
  const atendidos = [...new Map<number | null, string>([...c.agendamentos, ...servicos].map((x: any) => [x.cliente_id, x.cliente])).entries()].map(([cid, nome]) => [nome || '—',
    c.agendamentos.filter((a: any) => a.cliente_id === cid).map((a: any) => quando(a.inicio)).join(', ') || 'Sem agendamento', brl(soma(servicos.filter((i: any) => i.cliente_id === cid), bruto))]);
  const varios = new Set(c.itens.map((i: any) => i.cliente_id)).size > 1;

  let resto = Math.max(0, cent(total - soma(pags, (p) => p.valor ?? 0)));
  const linhas = pags.map((p) => { if (p.valor !== null) return { ...p, valor: p.valor }; const valor = resto; resto = 0; return { ...p, valor }; });
  const diferenca = cent(total - soma(linhas, (p) => p.valor));
  const mudar = (k: number, x: object) => setPags(pags.map((p) => (p.k === k ? { ...p, ...x } : p)));
  // Com um profissional só, a gorjeta é dele; com vários, alguém precisa escolher
  const profs = [...new Map<number, string>([...servicos, ...produtos].filter((i: any) => i.profissional_id).map((i: any) => [i.profissional_id, i.profissional])).entries()];
  const gProf = gor.prof || (profs.length === 1 ? profs[0][0] : '');
  const pronto = c.itens.length > 0 && !!caixaId && (gor.valor === 0 || (!!gor.forma && !!gProf)) && (total === 0 || (diferenca === 0 && linhas.length > 0 && linhas.every((p) => p.forma && p.valor > 0)));

  const fechar = async () => {
    setEnviando(true);
    try {
      const { data } = await api.patch(`/comandas/${c.id}/fechar`, {
        caixa_id: caixaId, pagamentos: total === 0 ? [] : linhas.map(({ forma, valor }) => ({ forma, valor })),
        descontos: Object.entries(desc).map(([item_id, valor]) => ({ item_id: Number(item_id), valor })),
        ...(gor.valor > 0 && { gorjeta: { valor: gor.valor, forma: gor.forma, profissional_id: gProf } }),
      });
      toast(`Comanda fechada: ${brl(data.recebido)}`); voltar();
    } catch (e) { alertaErro(e); setEnviando(false); }
  };

  const valores: [string, number][] = [['Total dos serviços', tServ], ['Desconto em serviços', dServ], ['Total dos produtos', tProd], ['Desconto em produtos', dProd], ['Total da comanda', total]];
  return (
    <Box>
      <Secao titulo="Agendamentos" sub="Agendamentos adicionados na comanda.">
        {c.agendamentos.length || c.cliente || varios ? <Tabela cab={['Cliente', 'Data e hora do agendamento', 'Total dos serviços']}
          linhas={atendidos.length ? atendidos : [[c.cliente, 'Sem agendamento', brl(tServ)]]} />
          : <Vazio texto="Nenhum agendamento adicionado!" />}
      </Secao>
      <Secao titulo="Produtos" sub="Produtos adicionados na comanda.">
        {produtos.length ? <Itens varios={varios} rotulo="Produto" itens={produtos} desc={desc} setDesc={setDesc} /> : <Vazio texto="Nenhum produto adicionado!" />}
      </Secao>
      <Secao titulo="Serviços" sub="Serviços adicionados na comanda.">
        {servicos.length ? <Itens varios={varios} rotulo="Serviço" itens={servicos} desc={desc} setDesc={setDesc} /> : <Vazio texto="Nenhum serviço adicionado!" />}
      </Secao>

      <Secao titulo="Valores">
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 3 }}>
          {valores.map(([rot, v]) => <TextField key={rot} label={rot} value={brl(v)} sx={{ '& input': { color: 'text.secondary' } }} slotProps={{ input: { readOnly: true } }}
            {...(rot === 'Total da comanda' && { focused: true, sx: { '& input, & label': { fontWeight: 700 }, '& input': { color: 'text.secondary', fontWeight: 700 } } })} />)}
        </Box>
      </Secao>

      <Secao titulo="Pagamento">
        <Stack spacing={2.5}>
          {total > 0 && <Box><Button variant="contained" color="success" startIcon={<Add />} onClick={() => setPags([...pags, { k: Math.max(-1, ...pags.map((p) => p.k)) + 1, forma: '', valor: null }])}>Adicionar forma de pagamento</Button></Box>}
          {caixa === null && <Alert severity="warning">Nenhum caixa aberto. <Link component={RouterLink} to="/caixa/fechamento">Abra o caixa</Link> para fechar a comanda.</Alert>}
          <TextField select required label="Caixa" value={caixaId} disabled={!caixa} onChange={(e) => setCaixaId(Number(e.target.value))}>
            {caixa && <MenuItem value={caixa.id}>Caixa #{caixa.id} · aberto em {quando(caixa.aberto_em)}{caixa.aberto_por && ` por ${caixa.aberto_por}`}</MenuItem>}
          </TextField>
          {total === 0 ? <Alert severity="info">O total da comanda é zero: não há pagamento a informar.</Alert> : linhas.map((p) => (
            <Stack key={p.k} direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'flex-start' }}>
              <TextField required fullWidth label="Valor" value={brl(p.valor)} onChange={(e) => mudar(p.k, { valor: lerDinheiro(e.target.value) })} inputProps={{ inputMode: 'numeric' }} />
              <TextField required select fullWidth label="Forma de pagamento" value={formas.some((f) => f.chave === p.forma) ? p.forma : ''} onChange={(e) => mudar(p.k, { forma: e.target.value })}
                helperText={p.forma === 'cartao_cadastrado' ? 'Só registra o recebimento: a cobrança no cartão não é feita por aqui.' : undefined}>
                {formas.map((f) => <MenuItem key={f.id} value={f.chave}>{f.nome}</MenuItem>)}
              </TextField>
              <IconButton color="error" aria-label="Remover forma de pagamento" onClick={() => setPags(pags.filter((x) => x.k !== p.k))} sx={{ width: 56, height: 56, alignSelf: { xs: 'flex-end', md: 'flex-start' } }}><DeleteOutline /></IconButton>
            </Stack>
          ))}
          {diferenca !== 0 && <Alert severity="warning">{diferenca > 0 ? `Falta informar ${brl(diferenca)}.` : `Os pagamentos passam do total em ${brl(-diferenca)}.`}</Alert>}
        </Stack>
      </Secao>

      <Secao titulo="Gorjeta" sub="Opcional. Fica separada: não entra no total da comanda, no faturamento nem na comissão.">
        {!profs.length ? <Typography color="text.secondary">Para registrar gorjeta, informe na comanda o profissional que atendeu.</Typography> : (
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'flex-start' }}>
            <TextField fullWidth label="Valor da gorjeta" value={brl(gor.valor)} onChange={(e) => setGor({ ...gor, valor: lerDinheiro(e.target.value) })} inputProps={{ inputMode: 'numeric' }} />
            <TextField select fullWidth required={gor.valor > 0} disabled={!gor.valor} label="Forma de pagamento da gorjeta" value={gor.forma} onChange={(e) => setGor({ ...gor, forma: e.target.value })}
              helperText={gor.forma === 'dinheiro' ? 'Entregue ao profissional: não conta no dinheiro esperado do caixa.' : undefined}>
              {formas.map((f) => <MenuItem key={f.id} value={f.chave}>{f.nome}</MenuItem>)}
            </TextField>
            <TextField select fullWidth required={gor.valor > 0} label="Quem recebe a gorjeta" value={gProf} disabled={!gor.valor || profs.length === 1} onChange={(e) => setGor({ ...gor, prof: Number(e.target.value) })}>
              {profs.map(([pid, nome]) => <MenuItem key={pid} value={pid}>{nome}</MenuItem>)}
            </TextField>
          </Stack>
        )}
      </Secao>

      <Card sx={{ p: 4 }}>
        <Stack direction="row" justifyContent="space-between" gap={2}>
          <Button variant="outlined" size="large" startIcon={<ArrowBack />} onClick={voltar}>Voltar</Button>
          <Button variant="contained" color="success" size="large" startIcon={<CheckBoxOutlined />} disabled={!pronto || enviando} onClick={fechar}>Fechar comanda</Button>
        </Stack>
      </Card>
    </Box>
  );
}
