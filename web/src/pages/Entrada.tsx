import { useEffect, useState, type ReactNode } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Card, LinearProgress, Link, Stack, TextField, Typography } from '@mui/material';
import { api, erroMsg } from '../api';
import { CartoesPlano, PagamentoPix, pedirPlano } from '../components/Assinar';
import { recarregarPlano, type PlanoInfo } from '../plano';
import { entrar, sair, useAppDispatch } from '../store';
import { FAIXA_POSTE, MARCA } from '../theme';

function Moldura({ canto, children }: { canto?: ReactNode; children: ReactNode }) {
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: MARCA.creme }}>
      <Box sx={{ height: 6, background: FAIXA_POSTE }} />
      <Box sx={{ maxWidth: 1120, mx: 'auto', px: 3, py: 4 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={5}>
          <Box>
            <Typography sx={{ fontFamily: MARCA.serif, fontWeight: 700, fontSize: 30 }}>Navalha</Typography>
            <Typography sx={{ fontSize: 11, fontWeight: 800, letterSpacing: 3, color: MARCA.couro }}>GESTÃO DE BARBEARIA</Typography>
          </Box>
          {canto}
        </Stack>
        {children}
      </Box>
    </Box>
  );
}

/** Página pública para mandar ao cliente: planos e teste grátis. */
export function PlanosPublicos() {
  const nav = useNavigate();
  const [d, setD] = useState<any>(null);
  const [erro, setErro] = useState('');
  useEffect(() => { api.get('/plataforma/planos').then((r) => setD(r.data)).catch((e) => setErro(erroMsg(e))); }, []);
  return (
    <Moldura canto={<Button component={RouterLink} to="/login">Entrar</Button>}>
      <Box sx={{ textAlign: 'center', mb: 5 }}>
        <Typography variant="h3" sx={{ fontSize: { xs: 34, md: 50 } }}>Sua barbearia organizada, do agendamento ao caixa</Typography>
        <Typography color="text.secondary" fontSize={19} mt={2}>Agenda, clube de assinatura, comandas, caixa e comissões num lugar só.</Typography>
        <Button component={RouterLink} to="/cadastro" variant="contained" size="large" sx={{ mt: 3, px: 5, py: 1.5, fontSize: 18 }}>Testar grátis por {d?.horas_teste ?? 48} horas</Button>
        <Typography color="text.secondary" fontSize={14} mt={1}>Sem cartão. Você só paga se quiser continuar.</Typography>
      </Box>
      {erro && <Alert severity="error">{erro}</Alert>}
      {!d && !erro && <LinearProgress />}
      {d && <CartoesPlano planos={d.planos} modulos={d.modulos} botao="Começar teste grátis" acao={() => nav('/cadastro')} />}
    </Moldura>
  );
}

const CAMPOS = [
  { k: 'nome', l: 'Seu nome', auto: 'name' }, { k: 'barbearia', l: 'Nome da barbearia', auto: 'organization' },
  { k: 'telefone', l: 'WhatsApp com DDD', auto: 'tel', tipo: 'tel' }, { k: 'email', l: 'E-mail', auto: 'email', tipo: 'email' },
  { k: 'senha', l: 'Crie uma senha', auto: 'new-password', tipo: 'password', ajuda: 'Pelo menos 8 caracteres' },
] as const;

export function CriarConta() {
  const dispatch = useAppDispatch();
  const nav = useNavigate();
  const [f, setF] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setErro(''); setEnviando(true);
    try { const { data } = await api.post('/auth/cadastro', f); dispatch(entrar(data)); nav('/', { replace: true }); }
    catch (x) { setErro(erroMsg(x)); setEnviando(false); }
  };
  return (
    <Moldura canto={<Button component={RouterLink} to="/planos">Ver planos</Button>}>
      <Card component="form" onSubmit={enviar} sx={{ maxWidth: 460, mx: 'auto', p: 4 }}>
        <Typography variant="h4">Teste grátis por 48 horas</Typography>
        <Typography color="text.secondary" mt={1} mb={3}>Todos os recursos do plano Full liberados. Não pedimos cartão.</Typography>
        <Stack spacing={2}>
          {erro && <Alert severity="error">{erro}</Alert>}
          {CAMPOS.map((c) => (
            <TextField key={c.k} label={c.l} required name={c.k} type={'tipo' in c ? c.tipo : 'text'} autoComplete={c.auto} helperText={'ajuda' in c ? c.ajuda : undefined}
              value={f[c.k] || ''} onChange={(e) => setF({ ...f, [c.k]: e.target.value })} />
          ))}
          <Button type="submit" variant="contained" size="large" disabled={enviando} sx={{ py: 1.4 }}>{enviando ? 'Criando sua barbearia...' : 'Começar agora'}</Button>
          <Typography textAlign="center" fontSize={14}>Já tem cadastro? <Link component={RouterLink} to="/login">Entrar</Link></Typography>
        </Stack>
      </Card>
    </Moldura>
  );
}

const MOTIVOS: Record<string, [string, string]> = {
  teste_vencido: ['Seu teste grátis terminou', 'Escolha um plano para continuar. Tudo o que você cadastrou está guardado.'],
  plano_vencido: ['Seu plano venceu', 'Renove para voltar a usar. Tudo o que você cadastrou está guardado.'],
};

/** Única tela de quem está sem acesso: escolher o plano e pagar. */
export function AcessoPausado({ plano }: { plano: PlanoInfo }) {
  const dispatch = useAppDispatch();
  const pedido = plano.solicitacoes.find((s) => s.tipo === 'plano');
  const [trocar, setTrocar] = useState(false);
  // Entra sozinho quando o pagamento é confirmado.
  useEffect(() => { const t = setInterval(() => { recarregarPlano().catch(() => {}); }, 20_000); return () => clearInterval(t); }, []);
  const [titulo, texto] = MOTIVOS[plano.empresa.situacao.motivo] || ['Seu acesso está pausado', 'Escolha um plano para voltar a usar. Tudo o que você cadastrou está guardado.'];
  return (
    <Moldura canto={<Button onClick={() => dispatch(sair())}>Sair</Button>}>
      <Box sx={{ textAlign: 'center', mb: 4 }}>
        <Typography variant="h3" sx={{ fontSize: { xs: 30, md: 42 } }}>{titulo}</Typography>
        <Typography color="text.secondary" fontSize={18} mt={1}>{texto}</Typography>
      </Box>
      {pedido && !trocar ? (
        <Card sx={{ maxWidth: 560, mx: 'auto', p: 4 }}>
          {pedido.copia_e_cola ? <PagamentoPix pedido={pedido} /> : <Alert severity="success">Recebemos seu pedido. Vamos chamar você no WhatsApp para combinar o pagamento.</Alert>}
          {!pedido.avisou_em && <Button fullWidth sx={{ mt: 2 }} onClick={() => setTrocar(true)}>Escolher outro plano</Button>}
        </Card>
      ) : <CartoesPlano planos={plano.planos} modulos={plano.modulos} botao="Assinar este plano" acao={async (p, c) => { if (await pedirPlano(p, c)) setTrocar(false); }} />}
    </Moldura>
  );
}
