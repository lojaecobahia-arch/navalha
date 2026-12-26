import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Card, Checkbox, Chip, Divider, FormControlLabel, Grid, IconButton, LinearProgress, MenuItem, Stack, Switch, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import WhatsApp from '@mui/icons-material/WhatsApp';
import Send from '@mui/icons-material/Send';
import Undo from '@mui/icons-material/Undo';
import { api, alertaErro, confirmar, toast, whatsapp } from '../api';
import { BotaoNovo, COR, Opcoes, RodapeForm, TabelaRegistros, dataHoraBR } from '../components/Fin';
import Secao from '../components/Secao';

// ───────────── Campanhas ─────────────

const PUBLICOS: [string, string, string?][] = [
  ['todos', 'Todos os clientes'], ['assinantes', 'Assinantes ativos'], ['sem_plano', 'Clientes sem plano'],
  ['ausentes', 'Clientes ausentes', 'Sem vir há quantos dias'], ['aniversariantes', 'Aniversariantes do mês'], ['novos', 'Clientes novos', 'Cadastrados nos últimos quantos dias'],
];
const nomePublico = (c: any) => {
  const p = PUBLICOS.find((x) => x[0] === c.publico);
  return p ? `${p[1]}${c.parametro ? ` (${c.parametro} dias)` : ''}` : c.publico;
};

export function Campanhas() {
  const nav = useNavigate();
  const [linhas, setLinhas] = useState<any[]>([]);
  const carregar = () => api.get('/modulos/campanhas').then((r) => setLinhas(r.data)).catch(alertaErro);
  useEffect(() => { carregar(); }, []);
  const excluir = async (c: any) => {
    if (!(await confirmar(`Excluir a campanha ${c.nome}?`, 'O histórico de envios dela também some.'))) return;
    try { await api.delete(`/modulos/campanhas/${c.id}`); carregar(); } catch (e) { alertaErro(e); }
  };
  return (
    <Secao titulo="Registros Ativos" sub="Campanhas de WhatsApp para a sua base.">
      <Box mb={3}><BotaoNovo onClick={() => nav('/campanhas/nova')}>Nova campanha</BotaoNovo></Box>
      <Divider sx={{ mb: 3 }} />
      <TabelaRegistros nomeCsv="campanhas.csv" carregar={carregar} linhas={linhas}
        colunas={[{ titulo: 'ID', valor: (c) => c.id, largura: 80 }, { titulo: 'Nome', valor: (c) => c.nome }, { titulo: 'Público', valor: nomePublico },
          { titulo: 'Enviados', valor: (c) => `${c.enviados} de ${c.publico_total}`, render: (c) => (
            <Box minWidth={140}><Typography fontSize={14}>{c.enviados} de {c.publico_total}</Typography><LinearProgress variant="determinate" value={c.publico_total ? c.enviados / c.publico_total * 100 : 0} /></Box>) },
          { titulo: 'Criada em', valor: (c) => dataHoraBR(c.criado_em) }]}
        opcoes={(c) => <Opcoes ver={() => nav(`/campanhas/${c.id}`)} excluir={() => excluir(c)} />} />
    </Secao>
  );
}

export function CampanhaNova() {
  const nav = useNavigate();
  const [c, setC] = useState({ nome: '', publico: 'ausentes', parametro: '45', mensagem: 'Oi #cliente_primeiro_nome, sentimos sua falta na #nome_empresa! Bora marcar um horário esta semana?' });
  const [prev, setPrev] = useState<any>(null);
  const comParam = PUBLICOS.find((p) => p[0] === c.publico)?.[2];
  useEffect(() => {
    api.get('/modulos/campanhas/previa', { params: { publico: c.publico, parametro: comParam ? c.parametro : undefined } }).then((r) => setPrev(r.data)).catch(() => setPrev(null));
  }, [c.publico, c.parametro]);
  const salvar = async () => {
    try { const r = await api.post('/modulos/campanhas', { ...c, parametro: comParam ? Number(c.parametro) : null }); toast('Campanha criada'); nav(`/campanhas/${r.data.id}`); } catch (e) { alertaErro(e); }
  };
  const exemplo = prev?.amostra?.[0];
  const msgEx = c.mensagem.replace(/#nome_cliente/g, exemplo?.nome || 'Cliente Nome').replace(/#cliente_primeiro_nome/g, (exemplo?.nome || 'Cliente').split(' ')[0])
    .replace(/#nome_empresa/g, 'sua barbearia').replace(/#email/g, exemplo?.email || 'cliente@email.com');
  return (
    <Box>
      <Secao titulo="Dados" sub="Preencha todos os campos obrigatórios.">
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 4 }}><TextField fullWidth required label="Nome da campanha" value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField select fullWidth label="Público" value={c.publico} onChange={(e) => setC({ ...c, publico: e.target.value })}>
            {PUBLICOS.map(([k, t]) => <MenuItem key={k} value={k}>{t}</MenuItem>)}</TextField></Grid>
          {comParam && <Grid size={{ xs: 12, md: 4 }}><TextField fullWidth type="number" label={comParam} value={c.parametro} onChange={(e) => setC({ ...c, parametro: e.target.value })} /></Grid>}
          <Grid size={12}><TextField fullWidth required multiline minRows={3} label="Mensagem" value={c.mensagem} onChange={(e) => setC({ ...c, mensagem: e.target.value })}
            helperText="Tags: #nome_cliente, #cliente_primeiro_nome, #email, #nome_empresa, #telefone_empresa" /></Grid>
        </Grid>
      </Secao>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Secao titulo="Quem recebe" sub="Só entra quem tem telefone cadastrado.">
            <Typography fontSize={32} fontWeight={800}>{prev?.total ?? '…'} <Typography component="span" color="text.secondary">clientes</Typography></Typography>
            {prev?.amostra?.map((a: any) => <Typography key={a.id} color="text.secondary">{a.nome} · {a.telefone}</Typography>)}
          </Secao>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Secao titulo="Prévia">
            <Box sx={{ bgcolor: '#E5DDD5', p: 2, borderRadius: 2 }}><Box sx={{ bgcolor: '#DCF8C6', p: 1.5, borderRadius: 2, maxWidth: '85%', ml: 'auto', whiteSpace: 'pre-wrap' }}>{msgEx}</Box></Box>
          </Secao>
        </Grid>
      </Grid>
      <RodapeForm voltar={() => nav('/campanhas')} textoEnviar="Criar campanha" onEnviar={salvar} />
    </Box>
  );
}

export function CampanhaVer() {
  const { id } = useParams();
  const nav = useNavigate();
  const [c, setC] = useState<any>(null);
  const [filtro, setFiltro] = useState<'todos' | 'pendentes' | 'enviados'>('pendentes');
  const carregar = () => api.get(`/modulos/campanhas/${id}`).then((r) => setC(r.data)).catch(alertaErro);
  useEffect(() => { carregar(); }, [id]);
  if (!c) return <LinearProgress />;
  const enviar = async (d: any) => {
    window.open(whatsapp(d.telefone, d.mensagem), '_blank');
    try { await api.post(`/modulos/campanhas/${c.id}/envios`, { cliente_id: d.id }); carregar(); } catch (e) { alertaErro(e); }
  };
  const desfazer = async (d: any) => { await api.post(`/modulos/campanhas/${c.id}/envios`, { cliente_id: d.id, desfazer: true }).catch(alertaErro); carregar(); };
  const env = c.destinos.filter((d: any) => d.enviado_em).length;
  const lista = c.destinos.filter((d: any) => filtro === 'todos' || (filtro === 'enviados' ? d.enviado_em : !d.enviado_em));
  return (
    <Box>
      <Card sx={{ p: 3, mb: 3 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
          <Box><Typography variant="h5" fontWeight={800}>{c.nome}</Typography><Typography color="text.secondary">{nomePublico(c)} · criada por {c.criado_por} em {dataHoraBR(c.criado_em)}</Typography></Box>
          <Button onClick={() => nav('/campanhas')}>Voltar</Button>
        </Stack>
        <Stack direction="row" spacing={2} alignItems="center" mt={2}>
          <Typography fontWeight={700}>{env} de {c.destinos.length} enviados</Typography>
          <LinearProgress variant="determinate" value={c.destinos.length ? env / c.destinos.length * 100 : 0} sx={{ flex: 1, height: 8, borderRadius: 4 }} />
        </Stack>
        <Alert severity="info" sx={{ mt: 2 }}>Cada clique abre o WhatsApp com a mensagem já escrita para o cliente. Enviou, a linha sai da fila. Com a Navalha IA e a Conexão com a Meta ligadas, o disparo pode ser feito pelo número oficial.</Alert>
      </Card>
      <Card sx={{ p: 3 }}>
        <Stack direction="row" spacing={1} mb={2}>
          {(['pendentes', 'enviados', 'todos'] as const).map((f) => <Chip key={f} label={f} onClick={() => setFiltro(f)} color={filtro === f ? 'primary' : 'default'} />)}
        </Stack>
        <Table size="small">
          <TableHead><TableRow>{['Cliente', 'Telefone', 'Mensagem', 'Enviado', ''].map((x) => <TableCell key={x} sx={{ fontWeight: 700 }}>{x}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {lista.map((d: any) => (
              <TableRow key={d.id}>
                <TableCell sx={{ fontWeight: 600 }}>{d.nome}</TableCell><TableCell>{d.telefone}</TableCell>
                <TableCell sx={{ maxWidth: 420, color: 'text.secondary', fontSize: 13 }}>{d.mensagem}</TableCell>
                <TableCell>{d.enviado_em ? dataHoraBR(d.enviado_em) : '—'}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  {d.enviado_em ? <IconButton size="small" title="Voltar para a fila" onClick={() => desfazer(d)}><Undo fontSize="small" /></IconButton>
                    : <Button size="small" color="success" variant="contained" startIcon={<WhatsApp />} onClick={() => enviar(d)}>Enviar</Button>}
                </TableCell>
              </TableRow>
            ))}
            {!lista.length && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>Nada aqui.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
    </Box>
  );
}

// ───────────── Navalha IA ─────────────

export function NavalhaIA() {
  const nav = useNavigate();
  const [d, setD] = useState<any>(null);
  const [c, setC] = useState<any>(null);
  const [chat, setChat] = useState<{ de: 'cliente' | 'ia'; t: string; ag?: number }[]>([]);
  const [msg, setMsg] = useState('');
  const [tel, setTel] = useState('');
  const fim = useRef<HTMLDivElement>(null);
  const carregar = () => api.get('/modulos/ia').then((r) => { setD(r.data); setC(r.data.config); }).catch(alertaErro);
  useEffect(() => { carregar(); }, []);
  useEffect(() => { fim.current?.scrollIntoView({ behavior: 'smooth' }); }, [chat]);
  if (!d || !c) return <LinearProgress />;
  const salvar = async () => { try { await api.put('/modulos/ia', c); toast('Configuração salva'); carregar(); } catch (e) { alertaErro(e); } };
  const falar = async (texto = msg) => {
    if (!texto.trim()) return;
    setChat((x) => [...x, { de: 'cliente', t: texto }]); setMsg('');
    try { const r = await api.post('/modulos/ia/simular', { mensagem: texto, telefone: tel }); setChat((x) => [...x, { de: 'ia', t: r.data.resposta, ag: r.data.agendamento_id }]); if (r.data.agendamento_id) carregar(); }
    catch (e) { alertaErro(e); }
  };
  const novaConversa = async () => { await api.post('/modulos/ia/simular/reiniciar', { telefone: tel }).catch(alertaErro); setChat([]); };
  const negrito = (t: string) => t.split(/(\*[^*\n]+\*)/g).map((p, i) => (/^\*[^*]+\*$/.test(p) ? <b key={i}>{p.slice(1, -1)}</b> : p));
  const acoes: [string, string][] = [['agendar', 'Agendar direto na agenda'], ['confirmar', 'Confirmar horários na véspera'], ['remarcar', 'Remarcar e cancelar'],
    ['recuperar', 'Chamar de volta quem parou de vir'], ['avaliacao', 'Pedir avaliação no Google depois do atendimento']];
  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" mb={3}>
        <Box><Typography variant="h4" fontWeight={800}>Navalha IA</Typography>
          <Typography color="text.secondary" fontSize={17}>Atende o WhatsApp da barbearia 24 horas: olha a agenda, diz se o horário está livre, oferece os mais próximos quando não está, marca, remarca e cancela. Sem custo de token: quem confere a agenda e grava o horário é o próprio sistema.</Typography></Box>
        <Chip label={c.ligada ? 'Ligada para os clientes' : 'Desligada'} color={c.ligada ? 'success' : 'default'} />
      </Stack>
      {!d.conectado && <Alert severity="warning" sx={{ mb: 3 }} action={<Button onClick={() => nav('/addons/meta')}>Conectar</Button>}>
        O WhatsApp oficial ainda não está conectado. Dá para configurar e testar no simulador; para atender clientes de verdade, faça a Conexão com a Meta.</Alert>}
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ p: 3, mb: 3 }}>
            <Typography fontWeight={700} fontSize={18} mb={2}>Como a IA atende</Typography>
            <Stack spacing={2}>
              <FormControlLabel control={<Switch checked={!!c.ligada} onChange={(e) => setC({ ...c, ligada: e.target.checked })} />} label="Atender os clientes pelo WhatsApp" />
              <Stack direction="row" spacing={2}>
                <TextField fullWidth label="Nome da assistente" value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} />
                <TextField select fullWidth label="Tom" value={c.tom} onChange={(e) => setC({ ...c, tom: e.target.value })}>
                  <MenuItem value="amigavel">Amigável</MenuItem><MenuItem value="formal">Formal</MenuItem><MenuItem value="descontraido">Descontraído</MenuItem></TextField>
              </Stack>
              <Stack direction="row" spacing={2}>
                <TextField fullWidth type="time" label="Atende a partir de" value={c.inicio} onChange={(e) => setC({ ...c, inicio: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
                <TextField fullWidth type="time" label="Até" value={c.fim} onChange={(e) => setC({ ...c, fim: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
              </Stack>
              <TextField fullWidth multiline minRows={2} label="Mensagem de boas-vindas" value={c.boas_vindas} onChange={(e) => setC({ ...c, boas_vindas: e.target.value })} />
              <Box>{acoes.map(([k, t]) => <FormControlLabel key={k} sx={{ display: 'flex' }} control={<Checkbox checked={!!c.acoes[k]} onChange={(e) => setC({ ...c, acoes: { ...c.acoes, [k]: e.target.checked } })} />} label={t} />)}</Box>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField fullWidth label="Link de avaliação no Google" placeholder="https://g.page/r/..." value={c.link_google} onChange={(e) => setC({ ...c, link_google: e.target.value })} />
                <TextField label="Recuperar após (dias)" type="number" value={c.dias_recuperar} onChange={(e) => setC({ ...c, dias_recuperar: Number(e.target.value) })} sx={{ width: { xs: '100%', sm: 200 } }} />
              </Stack>
              <Divider />
              <Typography fontWeight={600}>Modelo local (opcional)</Typography>
              <Typography fontSize={13} color="text.secondary" mt={-1}>Sem modelo, a IA já entende dia, hora, profissional e serviço. Um modelo local (Ollama, rodando num computador seu) só ajuda com frases fora do comum. Nada é pago por mensagem, e a agenda continua sendo conferida pelo sistema.</Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField fullWidth label="Endereço do Ollama" placeholder="http://192.168.0.10:11434" value={c.modelo_url || ''} onChange={(e) => setC({ ...c, modelo_url: e.target.value.trim() })} />
                <TextField fullWidth label="Modelo" placeholder="qwen2.5:3b" value={c.modelo_nome || ''} onChange={(e) => setC({ ...c, modelo_nome: e.target.value.trim() })} />
              </Stack>
              <Box textAlign="right"><Button variant="contained" onClick={salvar}>Salvar</Button></Box>
            </Stack>
          </Card>
          <Card sx={{ p: 3 }}>
            <Typography fontWeight={700} fontSize={18} mb={1}>Conversas recentes</Typography>
            <Typography color="text.secondary" fontSize={14} mb={1}>{d.metricas.total || 0} mensagens · <b>{d.metricas.marcados || 0} horários marcados</b> · {d.metricas.agendar || 0} pedidos de horário · {d.metricas.preco || 0} de preço · {d.metricas.remarcar || 0} de remarcação</Typography>
            {d.conversas.slice(0, 8).map((x: any) => (
              <Box key={x.id} sx={{ py: 1, borderBottom: '1px solid #F4F1EE' }}>
                <Typography fontSize={13} color="text.secondary">{x.criado_em.slice(0, 16)} · {x.canal === 'whatsapp' ? 'WhatsApp' : 'simulador'} · {x.intencao}{x.telefone ? ` · ${x.telefone}` : ''}</Typography>
                <Typography fontSize={14}><b>Cliente:</b> {x.mensagem}</Typography>
              </Box>
            ))}
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ p: 0, overflow: 'hidden', position: 'sticky', top: 110 }}>
            <Box sx={{ bgcolor: '#075E54', color: '#fff', px: 2.5, py: 1.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography fontWeight={700}>{c.nome} · simulador</Typography>
                <Button size="small" sx={{ color: '#fff' }} onClick={novaConversa}>Nova conversa</Button>
              </Stack>
              <Typography fontSize={12} sx={{ opacity: 0.85 }}>A mesma conversa do WhatsApp, com a sua agenda real. Nada é enviado ao cliente, mas o que você confirmar aqui entra de verdade na agenda.</Typography>
            </Box>
            <Box sx={{ bgcolor: '#E5DDD5', height: 420, overflowY: 'auto', p: 2 }}>
              {!chat.length && <Typography fontSize={14} color="text.secondary" textAlign="center" mt={4}>Escreva como um cliente escreveria. Exemplos abaixo.</Typography>}
              {chat.map((m, i) => (
                <Box key={i} sx={{ display: 'flex', justifyContent: m.de === 'cliente' ? 'flex-end' : 'flex-start', mb: 1 }}>
                  <Box sx={{ bgcolor: m.de === 'cliente' ? '#DCF8C6' : '#fff', px: 1.5, py: 1, borderRadius: 2, maxWidth: '80%', whiteSpace: 'pre-wrap', fontSize: 14 }}>
                    {negrito(m.t)}
                    {m.ag && <Box mt={1}><Chip size="small" color="success" label={`Na agenda · #${m.ag}`} onClick={() => nav('/agenda')} /></Box>}
                  </Box>
                </Box>
              ))}
              <div ref={fim} />
            </Box>
            <Box p={2}>
              <Stack direction="row" spacing={1} mb={1} flexWrap="wrap" useFlexGap>
                {['Oi', 'Tem horário amanhã às 15h com o Gustavo?', 'Quanto custa a barba?', 'Quero marcar corte e barba sexta de manhã', 'Quero remarcar meu horário', 'Quero cancelar'].map((s) => <Chip key={s} label={s} size="small" onClick={() => falar(s)} />)}
              </Stack>
              <TextField size="small" fullWidth label="Telefone de quem está falando (o cliente é achado ou cadastrado por ele)" value={tel} onChange={(e) => setTel(e.target.value)} sx={{ mb: 1 }} />
              <Stack direction="row" spacing={1}>
                <TextField size="small" fullWidth placeholder="Mensagem do cliente" value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') falar(); }} />
                <IconButton color="primary" onClick={() => falar()}><Send /></IconButton>
              </Stack>
            </Box>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}

// ───────────── Conexão com a Meta ─────────────

export function ConexaoMeta() {
  const [m, setM] = useState<any>(null);
  const [testando, setTestando] = useState(false);
  const carregar = () => api.get('/modulos/meta').then((r) => setM(r.data)).catch(alertaErro);
  useEffect(() => { carregar(); }, []);
  if (!m) return <LinearProgress />;
  const salvar = async () => { try { await api.put('/modulos/meta', m); toast('Dados salvos. Agora teste a conexão.'); carregar(); } catch (e) { alertaErro(e); } };
  const testar = async () => {
    setTestando(true);
    try { const r = await api.post('/modulos/meta/testar'); toast(r.data.status === 'conectado' ? 'Conectado!' : r.data.detalhe, r.data.status === 'conectado' ? 'success' : 'error'); carregar(); }
    catch (e) { alertaErro(e); } finally { setTestando(false); }
  };
  const cor: Record<string, any> = { conectado: 'success', erro: 'error', 'não testado': 'warning', desconectado: 'default' };
  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" mb={3}>
        <Box><Typography variant="h4" fontWeight={800}>Conexão com a Meta</Typography>
          <Typography color="text.secondary" fontSize={17}>Liga o número oficial do WhatsApp da barbearia ao Navalha. Vem junto com a Navalha IA.</Typography></Box>
        <Chip label={m.status} color={cor[m.status] || 'default'} />
      </Stack>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Card sx={{ p: 3 }}>
            <Typography fontWeight={700} fontSize={18} mb={2}>Dados do WhatsApp Business</Typography>
            <Stack spacing={2}>
              <TextField label="Número com DDI e DDD" placeholder="55 71 99999-0000" value={m.numero} onChange={(e) => setM({ ...m, numero: e.target.value })} />
              <TextField label="Phone Number ID" value={m.phone_id} onChange={(e) => setM({ ...m, phone_id: e.target.value.replace(/\D/g, '') })} />
              <TextField label="WhatsApp Business Account ID" value={m.waba_id} onChange={(e) => setM({ ...m, waba_id: e.target.value.replace(/\D/g, '') })} />
              <TextField label="Token de acesso permanente" type="password" value={m.token} onChange={(e) => setM({ ...m, token: e.target.value })}
                helperText={m.tem_token ? 'Já existe um token salvo. Deixe como está para manter.' : 'Gerado no Gerenciador de Negócios, em Usuários do sistema.'} />
              <TextField label="Chave secreta do app (App Secret)" type="password" value={m.app_secret} onChange={(e) => setM({ ...m, app_secret: e.target.value })}
                helperText={m.tem_app_secret ? 'Já existe uma chave salva.' : 'Em Configurações do app › Básico. Com ela, o Navalha só aceita mensagens que vieram mesmo da Meta.'} />
              {m.detalhe && <Alert severity={m.status === 'conectado' ? 'success' : 'error'}>{m.detalhe}{m.testado_em && <><br /><small>Testado em {m.testado_em}</small></>}</Alert>}
              <Stack direction="row" spacing={1} justifyContent="flex-end">
                <Button variant="outlined" disabled={testando || !m.tem_token} onClick={testar}>{testando ? 'Testando…' : 'Testar conexão'}</Button>
                <Button variant="contained" onClick={salvar}>Salvar</Button>
              </Stack>
            </Stack>
          </Card>
          <Card sx={{ p: 3, mt: 3 }}>
            <Typography fontWeight={700} fontSize={18} mb={1}>Webhook (para a IA receber as mensagens)</Typography>
            <Typography fontSize={14} color="text.secondary" mb={2}>Em Configurações do app › WhatsApp › Configuração, cadastre o endereço abaixo e assine o campo <b>messages</b>.</Typography>
            <Stack spacing={2}>
              <TextField label="URL de retorno" value={`${window.location.origin}${m.webhook_caminho || '/api/whatsapp/webhook'}`} slotProps={{ input: { readOnly: true } }}
                helperText="A Meta precisa alcançar este endereço pela internet, com https. Num computador local, use um túnel (Cloudflare Tunnel) ou o domínio do servidor." />
              <TextField label="Token de verificação" value={m.verify_token || ''} slotProps={{ input: { readOnly: true } }} helperText="Cole este mesmo valor no campo Verify token da Meta." />
            </Stack>
            <Alert severity="success" sx={{ mt: 2 }}>Responder ao cliente em até 24 horas depois da mensagem dele é atendimento e não é cobrado pela Meta. A IA também não paga token: a agenda é lida pelo próprio sistema.</Alert>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 5 }}>
          <Card sx={{ p: 3 }}>
            <Typography fontWeight={700} fontSize={18} mb={1.5}>Passo a passo</Typography>
            {['Crie (ou use) uma conta no Gerenciador de Negócios da Meta, verificada com o CNPJ da barbearia.',
              'Em WhatsApp Manager, adicione o número oficial. Ele não pode estar em uso no app comum do WhatsApp.',
              'Em Configurações do app › WhatsApp › Configuração da API, copie o Phone Number ID e o WhatsApp Business Account ID.',
              'Em Usuários do sistema, gere um token permanente com as permissões whatsapp_business_messaging e whatsapp_business_management.',
              'Cole tudo aqui, salve e clique em Testar conexão.',
              'Cadastre o webhook (ao lado) e ligue a Navalha IA em Add-ons › Navalha IA.'].map((t, i) => (
              <Stack key={i} direction="row" spacing={1.5} mb={1.5}><Box sx={{ width: 26, height: 26, borderRadius: 13, bgcolor: COR.azul, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 13, flexShrink: 0 }}>{i + 1}</Box>
                <Typography fontSize={14}>{t}</Typography></Stack>
            ))}
            <Alert severity="info" sx={{ mt: 1 }}>O token fica guardado só no servidor da barbearia e nunca volta inteiro para a tela.</Alert>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}

