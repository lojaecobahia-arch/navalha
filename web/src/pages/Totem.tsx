import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import QRCode from 'qrcode';
import { Alert, Box, Button, CircularProgress, Dialog, DialogContent, Stack, TextField, Typography } from '@mui/material';
import ContentCut from '@mui/icons-material/ContentCut';
import Backspace from '@mui/icons-material/BackspaceOutlined';
import EventAvailable from '@mui/icons-material/EventAvailable';
import CalendarMonth from '@mui/icons-material/CalendarMonth';
import Payments from '@mui/icons-material/Payments';
import CheckCircle from '@mui/icons-material/CheckCircle';
import ArrowBack from '@mui/icons-material/ArrowBack';
import QrCode2 from '@mui/icons-material/QrCode2';
import CreditCard from '@mui/icons-material/CreditCard';
import { FAIXA_POSTE, MARCA } from '../theme';

export const CHAVE_TOTEM = 'navalha_totem_chave';
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBR = (d: string) => d.split('-').reverse().slice(0, 2).join('/');
const somaDias = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const telFmt = (d: string) => (d.length <= 2 ? d : d.length <= 7 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7, 11)}`);

type Tela = 'inicio' | 'telefone' | 'nome' | 'cliente' | 'servico' | 'profissional' | 'horario' | 'confirmar' | 'pagar' | 'pix' | 'cartao' | 'fim';

const CREME = '#F7EEDF';

function Grande({ children, onClick, cor = MARCA.couro, disabled, icone, sx }: any) {
  return (
    <Button fullWidth variant="contained" disabled={disabled} onClick={onClick} startIcon={icone}
      sx={{ py: 2.2, fontSize: 22, borderRadius: 3, bgcolor: cor, '&:hover': { bgcolor: cor, filter: 'brightness(1.08)' }, ...sx }}>{children}</Button>
  );
}

function Opcao({ titulo, sub, onClick, sel }: { titulo: string; sub?: string; onClick: () => void; sel?: boolean }) {
  return (
    <Box onClick={onClick} sx={{ p: 2.5, borderRadius: 3, cursor: 'pointer', bgcolor: sel ? 'rgba(var(--nv-destaque-rgb),.22)' : 'rgba(255,255,255,.06)',
      border: `2px solid ${sel ? MARCA.latao : 'rgba(255,255,255,.12)'}`, '&:active': { transform: 'scale(.98)' }, transition: 'transform .1s' }}>
      <Typography sx={{ fontSize: 22, fontWeight: 700, color: CREME }}>{titulo}</Typography>
      {sub && <Typography sx={{ fontSize: 16, color: '#CDBFAC' }}>{sub}</Typography>}
    </Box>
  );
}

/** Tela de autoatendimento para o tablet da recepção. */
export default function Totem() {
  const [chave] = useState(() => {
    const q = new URLSearchParams(window.location.search).get('k');
    if (q) { localStorage.setItem(CHAVE_TOTEM, q); window.history.replaceState(null, '', '/totem'); }
    return q || localStorage.getItem(CHAVE_TOTEM) || '';
  });
  const http = useRef(axios.create({ baseURL: '/api/totem/p', headers: { 'x-totem': chave } })).current;
  const [ini, setIni] = useState<any>(null);
  const [erroIni, setErroIni] = useState('');
  const [tela, setTela] = useState<Tela>('inicio');
  const [tel, setTel] = useState('');
  const [nome, setNome] = useState('');
  const [sit, setSit] = useState<any>(null);
  const [ag, setAg] = useState<any>({});
  const [horas, setHoras] = useState<any[] | null>(null);
  const [pag, setPag] = useState<any>(null);
  const [fim, setFim] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [sair, setSair] = useState(false);
  const [qr, setQr] = useState('');
  const [pin, setPin] = useState('');
  const toques = useRef<number[]>([]);

  const recomecar = useCallback(() => { setTela('inicio'); setTel(''); setNome(''); setSit(null); setAg({}); setHoras(null); setPag(null); setErro(''); }, []);

  useEffect(() => {
    if (!chave) { setErroIni('Este aparelho ainda não foi autorizado. Abra o totem pelo painel do Navalha (Add-ons › Navalha Totem).'); return; }
    http.get('/inicio').then((r) => setIni(r.data)).catch((e) => setErroIni(e?.response?.data?.message || 'Não consegui falar com o sistema.'));
  }, [chave, http]);

  // Sem toque por 45 s (ou 8 s numa tela de conclusão), volta ao início.
  useEffect(() => {
    if (tela === 'inicio') return;
    let t = window.setTimeout(recomecar, tela === 'fim' ? 8000 : 45000);
    const mexeu = () => { clearTimeout(t); t = window.setTimeout(recomecar, tela === 'fim' ? 8000 : 45000); };
    window.addEventListener('pointerdown', mexeu);
    return () => { clearTimeout(t); window.removeEventListener('pointerdown', mexeu); };
  }, [tela, recomecar]);

  const chamar = async (fn: () => Promise<any>) => {
    setErro(''); setOcupado(true);
    try { return await fn(); } catch (e: any) { setErro(e?.response?.data?.message || 'Algo deu errado. Tente de novo.'); return null; } finally { setOcupado(false); }
  };

  const identificar = async () => {
    const r = await chamar(() => http.post('/identificar', { telefone: tel }));
    if (!r) return;
    if (r.data.novo) setTela('nome'); else { setSit(r.data); setTela('cliente'); }
  };
  const cadastrar = async () => {
    const r = await chamar(() => http.post('/cadastrar', { telefone: tel, nome }));
    if (r) { setSit(r.data); setTela('cliente'); }
  };
  const checkin = async (a: any) => {
    const r = await chamar(() => http.post('/checkin', { cliente_id: sit.cliente.id, agendamento_id: a.id }));
    if (r) { setSit(r.data); setFim(`Check-in feito, ${sit.cliente.nome}! Avisamos o ${a.profissional.split(' ')[0]} que você chegou. Fique à vontade.`); setTela('fim'); }
  };
  const buscarHoras = async (data: string, a = ag) => {
    setHoras(null); setAg({ ...a, data });
    const r = await chamar(() => http.post('/horarios', { servico_id: a.servico.id, profissional_id: a.prof?.id || 0, data }));
    setHoras(r ? r.data.horarios : []);
  };
  const agendar = async () => {
    const r = await chamar(() => http.post('/agendar', { cliente_id: sit.cliente.id, servico_id: ag.servico.id, profissional_id: ag.hora.prof_id, data: ag.data, hora: ag.hora.hora }));
    if (r) { setSit(r.data); setFim(`Agendado, ${sit.cliente.nome}! ${ag.servico.nome} ${ag.data === somaDias(0) ? 'hoje' : `em ${dataBR(ag.data)}`} às ${ag.hora.hora} com ${ag.hora.profissional}.`); setTela('fim'); }
  };
  const pagar = async (forma: 'pix' | 'cartao') => {
    const r = await chamar(() => http.post('/pagar', { cliente_id: sit.cliente.id, comanda_id: sit.comanda.id, forma }));
    if (r) {
      setQr('');
      if (r.data.copia_e_cola) QRCode.toDataURL(r.data.copia_e_cola, { width: 420, margin: 2, errorCorrectionLevel: 'M' }).then(setQr).catch(() => setQr(''));
      setPag(r.data); setTela(forma);
    }
  };
  const tocarLogo = () => {
    const agora = Date.now();
    toques.current = [...toques.current.filter((t) => agora - t < 2000), agora];
    if (toques.current.length >= 5) { toques.current = []; setPin(''); setSair(true); }
  };
  const confirmarSaida = async () => {
    const r = await http.post('/sair', { pin }).catch(() => null);
    if (r?.data?.ok) window.location.href = '/addons/totem'; else setPin('');
  };

  const voltar = (para: Tela) => <Button startIcon={<ArrowBack />} onClick={() => { setErro(''); setTela(para); }} sx={{ color: '#CDBFAC', fontSize: 18, mb: 2 }}>Voltar</Button>;
  const titulo = (t: string, s?: string) => (
    <Box mb={3}>
      <Typography sx={{ fontFamily: MARCA.serif, fontWeight: 700, fontSize: { xs: 32, md: 42 }, color: CREME, lineHeight: 1.1 }}>{t}</Typography>
      {s && <Typography sx={{ fontSize: 20, color: '#CDBFAC', mt: 1 }}>{s}</Typography>}
    </Box>
  );

  let corpo: React.ReactNode = null;
  if (erroIni) corpo = <Alert severity="warning" sx={{ fontSize: 18 }}>{erroIni}</Alert>;
  else if (!ini) corpo = <CircularProgress sx={{ color: MARCA.latao }} />;
  else if (tela === 'inicio') corpo = (
    <Box onClick={() => setTela('telefone')} sx={{ cursor: 'pointer', textAlign: 'center', py: 6 }}>
      <Box sx={{ width: 120, height: 120, mx: 'auto', mb: 4, borderRadius: '50%', border: `3px solid ${MARCA.latao}`, color: MARCA.latao, display: 'grid', placeItems: 'center' }}>
        <ContentCut sx={{ fontSize: 56 }} />
      </Box>
      <Typography sx={{ fontFamily: MARCA.serif, fontWeight: 700, fontSize: { xs: 44, md: 64 }, color: CREME, lineHeight: 1 }}>{ini.empresa.nome}</Typography>
      <Typography sx={{ fontSize: 24, color: '#CDBFAC', mt: 2, mb: 6 }}>{ini.boas_vindas}</Typography>
      <Box sx={{ display: 'inline-block', px: 6, py: 2.2, borderRadius: 99, bgcolor: MARCA.couro, color: '#fff', fontSize: 24, fontWeight: 800, animation: 'pulsar 2s infinite',
        '@keyframes pulsar': { '0%,100%': { boxShadow: `0 0 0 0 ${MARCA.latao}66` }, '50%': { boxShadow: `0 0 0 18px ${MARCA.latao}00` } } }}>Começar</Box>
      <Stack direction="row" justifyContent="center" spacing={4} mt={6} sx={{ color: '#CDBFAC', fontSize: 18 }}>
        <span>✓ Check-in</span>{ini.permitir_agendar && <span>✓ Agendar</span>}{ini.permitir_pagar && <span>✓ Pagar</span>}
      </Stack>
    </Box>
  );
  else if (tela === 'telefone') corpo = (
    <Box maxWidth={440} mx="auto">
      {voltar('inicio')}
      {titulo('Qual é o seu celular?', 'Com DDD. É assim que encontramos você.')}
      <Box sx={{ textAlign: 'center', fontSize: 40, fontWeight: 800, color: CREME, py: 2, mb: 2, borderBottom: `3px solid ${MARCA.latao}`, minHeight: 72, letterSpacing: 1 }}>{telFmt(tel) || ' '}</Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5, mb: 3 }}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'apagar', '0', 'limpar'].map((k) => (
          <Button key={k} onClick={() => setTel((t) => (k === 'apagar' ? t.slice(0, -1) : k === 'limpar' ? '' : t.length < 11 ? t + k : t))}
            sx={{ py: 2.2, fontSize: 30, fontWeight: 700, color: CREME, bgcolor: 'rgba(255,255,255,.07)', borderRadius: 3, '&:hover': { bgcolor: 'rgba(255,255,255,.12)' } }}>
            {k === 'apagar' ? <Backspace /> : k === 'limpar' ? <Typography fontSize={16}>Limpar</Typography> : k}
          </Button>
        ))}
      </Box>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <Grande disabled={tel.length < 10 || ocupado} onClick={identificar}>{ocupado ? 'Procurando…' : 'Continuar'}</Grande>
    </Box>
  );
  else if (tela === 'nome') corpo = (
    <Box maxWidth={560} mx="auto">
      {voltar('telefone')}
      {titulo('Primeira vez por aqui?', 'Digite seu nome para criarmos seu cadastro.')}
      <TextField fullWidth autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome completo"
        slotProps={{ input: { sx: { fontSize: 28, bgcolor: '#FFFDF9', borderRadius: 3 } } }} sx={{ mb: 3 }} />
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <Grande disabled={nome.trim().length < 3 || ocupado} onClick={cadastrar}>Criar meu cadastro</Grande>
    </Box>
  );
  else if (tela === 'cliente' && sit) corpo = (
    <Box maxWidth={720} mx="auto">
      {titulo(`Olá, ${sit.cliente.nome}!`, 'O que você quer fazer?')}
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <Stack spacing={2}>
        {sit.agendamentos.map((a: any) => (
          <Box key={a.id} sx={{ p: 3, borderRadius: 3, bgcolor: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.12)' }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
              <EventAvailable sx={{ fontSize: 40, color: MARCA.latao }} />
              <Box flex={1}>
                <Typography sx={{ fontSize: 24, fontWeight: 800, color: CREME }}>Hoje às {a.hora}</Typography>
                <Typography sx={{ fontSize: 18, color: '#CDBFAC' }}>{a.servicos} com {a.profissional.split(' ')[0]}</Typography>
              </Box>
              {a.status === 'chegou'
                ? <Stack direction="row" spacing={1} alignItems="center" sx={{ color: '#7FD3A5', fontSize: 20, fontWeight: 700 }}><CheckCircle /> <span>Check-in feito</span></Stack>
                : <Box minWidth={240}><Grande disabled={ocupado} onClick={() => checkin(a)}>Fazer check-in</Grande></Box>}
            </Stack>
          </Box>
        ))}
        {!sit.agendamentos.length && <Typography sx={{ fontSize: 18, color: '#CDBFAC' }}>Você não tem horário marcado para hoje.</Typography>}
        {ini.permitir_agendar && <Grande icone={<CalendarMonth />} cor={MARCA.cafe2} sx={{ border: `2px solid ${MARCA.latao}` }} onClick={() => { setAg({}); setTela('servico'); }}>Agendar um horário</Grande>}
        {ini.permitir_pagar && sit.comanda && (ini.pix || ini.cartao) && (
          <Grande icone={<Payments />} cor={MARCA.cafe2} sx={{ border: `2px solid ${MARCA.latao}` }} onClick={() => setTela('pagar')}>
            Pagar minha comanda · {brl(sit.comanda.total)}
          </Grande>
        )}
        <Button onClick={recomecar} sx={{ color: '#CDBFAC', fontSize: 18 }}>Não sou eu · sair</Button>
      </Stack>
    </Box>
  );
  else if (tela === 'servico') corpo = (
    <Box maxWidth={820} mx="auto">
      {voltar('cliente')}
      {titulo('Qual serviço?')}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
        {ini.servicos.map((s: any) => <Opcao key={s.id} titulo={s.nome} sub={`${s.duracao_min} min · ${brl(s.preco)}`} onClick={() => { setAg({ servico: s }); setTela('profissional'); }} />)}
      </Box>
    </Box>
  );
  else if (tela === 'profissional') corpo = (
    <Box maxWidth={820} mx="auto">
      {voltar('servico')}
      {titulo('Com quem?', ag.servico?.nome)}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
        <Opcao titulo="Qualquer profissional" sub="O primeiro horário livre" onClick={() => { const a = { ...ag, prof: null }; setTela('horario'); buscarHoras(somaDias(0), a); }} />
        {ini.profissionais.map((p: any) => <Opcao key={p.id} titulo={p.nome} onClick={() => { const a = { ...ag, prof: p }; setTela('horario'); buscarHoras(somaDias(0), a); }} />)}
      </Box>
    </Box>
  );
  else if (tela === 'horario') corpo = (
    <Box maxWidth={900} mx="auto">
      {voltar('profissional')}
      {titulo('Escolha o horário', `${ag.servico?.nome}${ag.prof ? ` com ${ag.prof.nome.split(' ')[0]}` : ''}`)}
      <Stack direction="row" spacing={1.5} mb={3}>
        {[0, 1, 2].map((n) => {
          const d = somaDias(n);
          return <Box key={n} flex={1}><Opcao sel={ag.data === d} titulo={n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : dataBR(d)} sub={n < 2 ? dataBR(d) : undefined} onClick={() => buscarHoras(d)} /></Box>;
        })}
      </Stack>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      {horas === null ? <CircularProgress sx={{ color: MARCA.latao }} /> : horas.length === 0
        ? <Typography sx={{ fontSize: 20, color: '#CDBFAC' }}>Sem horários livres nesse dia. Tente outro dia.</Typography>
        : (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' }, gap: 1.5, maxHeight: '52vh', overflowY: 'auto', pr: 1 }}>
            {horas.map((h) => <Opcao key={`${h.prof_id}-${h.hora}`} titulo={h.hora} sub={h.profissional} onClick={() => { setAg({ ...ag, hora: h }); setTela('confirmar'); }} />)}
          </Box>
        )}
    </Box>
  );
  else if (tela === 'confirmar') corpo = (
    <Box maxWidth={600} mx="auto">
      {voltar('horario')}
      {titulo('Confere para mim?')}
      <Box sx={{ p: 3, borderRadius: 3, bgcolor: 'rgba(255,255,255,.06)', border: `2px solid ${MARCA.latao}`, mb: 3 }}>
        {[['Serviço', ag.servico?.nome], ['Profissional', ag.hora?.profissional], ['Dia', ag.data === somaDias(0) ? `Hoje, ${dataBR(ag.data)}` : dataBR(ag.data || '')], ['Horário', ag.hora?.hora], ['Valor', brl(ag.servico?.preco || 0)]].map(([a, b]) => (
          <Stack key={a} direction="row" justifyContent="space-between" sx={{ py: 1.2, borderBottom: '1px solid rgba(255,255,255,.08)' }}>
            <Typography sx={{ fontSize: 20, color: '#CDBFAC' }}>{a}</Typography><Typography sx={{ fontSize: 22, fontWeight: 800, color: CREME }}>{b}</Typography>
          </Stack>
        ))}
      </Box>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <Grande disabled={ocupado} onClick={agendar}>Confirmar agendamento</Grande>
    </Box>
  );
  else if (tela === 'pagar' && sit?.comanda) corpo = (
    <Box maxWidth={600} mx="auto">
      {voltar('cliente')}
      {titulo('Sua comanda', `Comanda #${sit.comanda.id}`)}
      <Box sx={{ p: 3, borderRadius: 3, bgcolor: 'rgba(255,255,255,.06)', mb: 3 }}>
        {sit.comanda.itens.map((i: any, n: number) => (
          <Stack key={n} direction="row" justifyContent="space-between" sx={{ py: 1 }}>
            <Typography sx={{ fontSize: 19, color: CREME }}>{i.qtd > 1 ? `${i.qtd}× ` : ''}{i.descricao}</Typography>
            <Typography sx={{ fontSize: 19, color: CREME }}>{brl(i.qtd * i.valor_unit)}</Typography>
          </Stack>
        ))}
        <Stack direction="row" justifyContent="space-between" sx={{ pt: 2, mt: 1, borderTop: `2px dashed ${MARCA.latao}` }}>
          <Typography sx={{ fontSize: 24, fontWeight: 800, color: CREME }}>Total</Typography>
          <Typography sx={{ fontSize: 28, fontWeight: 800, color: MARCA.latao }}>{brl(sit.comanda.total)}</Typography>
        </Stack>
      </Box>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <Stack spacing={1.5}>
        {ini.pix && <Grande icone={<QrCode2 />} disabled={ocupado} onClick={() => pagar('pix')}>Pagar com Pix</Grande>}
        {ini.cartao && <Grande icone={<CreditCard />} cor={MARCA.cafe2} sx={{ border: `2px solid ${MARCA.latao}` }} disabled={ocupado} onClick={() => pagar('cartao')}>Cartão na maquininha</Grande>}
      </Stack>
    </Box>
  );
  else if (tela === 'pix' && pag) corpo = (
    <Box maxWidth={640} mx="auto">
      {voltar('pagar')}
      {titulo(`Pix de ${brl(pag.total)}`, 'Abra o app do seu banco e leia o QR Code. Se preferir, use o Pix copia e cola.')}
      {qr && (
        <Box sx={{ textAlign: 'center', mb: 2 }}>
          <Box component="img" src={qr} alt="QR Code do Pix" sx={{ width: { xs: 260, md: 320 }, height: { xs: 260, md: 320 }, borderRadius: 3, bgcolor: '#fff', p: 1, border: `4px solid ${MARCA.latao}` }} />
        </Box>
      )}
      <Box sx={{ p: 2, borderRadius: 3, bgcolor: '#FFFDF9', color: '#241D18', fontFamily: 'monospace', fontSize: 13, wordBreak: 'break-all', mb: 2 }}>{pag.copia_e_cola}</Box>
      <Stack direction="row" spacing={1.5}>
        <Grande cor={MARCA.cafe2} sx={{ border: `2px solid ${MARCA.latao}` }} onClick={() => navigator.clipboard?.writeText(pag.copia_e_cola)}>Copiar código</Grande>
        <Grande onClick={() => { setFim('Obrigado! A recepção confere o Pix e fecha sua comanda.'); setTela('fim'); }}>Já paguei</Grande>
      </Stack>
    </Box>
  );
  else if (tela === 'cartao' && pag) corpo = (
    <Box maxWidth={600} mx="auto" textAlign="center">
      <CreditCard sx={{ fontSize: 90, color: MARCA.latao, mb: 2 }} />
      {titulo(`${brl(pag.total)} no cartão`, 'Já avisamos a recepção. É só ir até o balcão e passar o cartão na maquininha.')}
      <Grande onClick={() => { setFim('Combinado! A recepção já está com a sua comanda.'); setTela('fim'); }}>Entendi</Grande>
    </Box>
  );
  else if (tela === 'fim') corpo = (
    <Box textAlign="center" maxWidth={680} mx="auto" py={4}>
      <CheckCircle sx={{ fontSize: 110, color: '#7FD3A5', mb: 2 }} />
      <Typography sx={{ fontFamily: MARCA.serif, fontWeight: 700, fontSize: { xs: 30, md: 40 }, color: CREME, lineHeight: 1.2 }}>{fim}</Typography>
      <Button onClick={recomecar} sx={{ mt: 5, color: '#CDBFAC', fontSize: 20 }}>Concluir</Button>
    </Box>
  );

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: MARCA.cafe, backgroundImage: 'radial-gradient(70% 60% at 50% 0%, rgba(var(--nv-destaque-rgb),.18), transparent 70%)', display: 'flex', flexDirection: 'column', userSelect: 'none' }}>
      <Box sx={{ height: 8, background: FAIXA_POSTE }} />
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: { xs: 2, md: 5 }, py: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" onClick={tocarLogo} sx={{ cursor: 'default' }}>
          <Box sx={{ width: 12, height: 34, borderRadius: 1, background: FAIXA_POSTE, border: `2px solid ${MARCA.latao}` }} />
          <Typography sx={{ fontFamily: MARCA.serif, fontWeight: 700, fontSize: 24, color: CREME }}>Navalha</Typography>
        </Stack>
        <Typography sx={{ color: '#8C7F70', fontSize: 15 }}>Autoatendimento</Typography>
      </Stack>
      <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', px: { xs: 2, md: 5 }, pb: 6 }}>
        <Box width="100%">{corpo}</Box>
      </Box>
      <Dialog open={sair} onClose={() => setSair(false)}>
        <DialogContent sx={{ p: 4 }}>
          <Typography variant="h6" mb={2}>Sair do modo totem</Typography>
          <TextField autoFocus type="password" label="PIN da recepção" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            onKeyDown={(e) => e.key === 'Enter' && confirmarSaida()} fullWidth sx={{ mb: 2 }} />
          <Stack direction="row" spacing={1}><Button onClick={() => setSair(false)}>Cancelar</Button><Button variant="contained" onClick={confirmarSaida}>Sair</Button></Stack>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
