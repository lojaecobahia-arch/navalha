import { useFormik } from 'formik';
import { Link as RouterLink } from 'react-router-dom';
import * as Yup from 'yup';
import { Alert, Box, Button, Link, Stack, TextField, Typography } from '@mui/material';
import { FAIXA_POSTE, MARCA } from '../theme';
import ContentCut from '@mui/icons-material/ContentCut';
import { useState } from 'react';
import { api, erroMsg } from '../api';
import { entrarComPasskey, temPasskey } from '../passkey';
import { entrar, useAppDispatch } from '../store';

export default function Login() {
  const dispatch = useAppDispatch();
  const [erro, setErro] = useState('');
  const [etapa, setEtapa] = useState<{ desafio: string; passkey: boolean } | null>(null); // senha certa, falta o segundo fator
  const [codigo, setCodigo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const segunda = async (pedido: () => Promise<any>) => {
    setErro(''); setEnviando(true);
    try { dispatch(entrar(await pedido())); } catch (e: any) {
      if (e?.response?.status === 401) setEtapa(null);
      setErro(e?.name === 'NotAllowedError' ? 'A confirmação foi cancelada. Tente de novo ou use o código do aplicativo.' : erroMsg(e));
      setEnviando(false);
    }
  };
  const f = useFormik({
    initialValues: { email: '', senha: '' },
    validationSchema: Yup.object({
      email: Yup.string().email('E-mail inválido').required('Informe o e-mail'),
      senha: Yup.string().required('Informe a senha'),
    }),
    onSubmit: async (v) => {
      setErro('');
      try {
        const { data } = await api.post('/auth/login', v);
        if (data.etapa) { setCodigo(''); setEnviando(false); setEtapa(data); } else dispatch(entrar(data));
      } catch (e) {
        setErro(erroMsg(e));
      }
    },
  });

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.1fr 1fr' }, bgcolor: MARCA.creme }}>
      <Box sx={{ display: { xs: 'none', md: 'flex' }, position: 'relative', overflow: 'hidden', bgcolor: MARCA.cafe, color: '#F7EEDF', p: 7, flexDirection: 'column', justifyContent: 'space-between',
        backgroundImage: 'radial-gradient(90% 70% at 15% 10%, rgba(var(--nv-destaque-rgb),.22), transparent 60%), radial-gradient(60% 50% at 100% 100%, rgba(163,50,43,.25), transparent 70%)' }}>
        <Box sx={{ position: 'absolute', right: 70, top: 0, bottom: 0, width: 34, background: FAIXA_POSTE, opacity: 0.9, borderLeft: `3px solid ${MARCA.latao}`, borderRight: `3px solid ${MARCA.latao}` }} />
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Box sx={{ width: 44, height: 44, borderRadius: '50%', border: `2px solid ${MARCA.latao}`, color: MARCA.latao, display: 'grid', placeItems: 'center' }}><ContentCut fontSize="small" /></Box>
          <Typography sx={{ fontSize: 11, fontWeight: 800, letterSpacing: 4, color: MARCA.latao }}>DESDE A PRIMEIRA NAVALHADA</Typography>
        </Stack>
        <Box sx={{ maxWidth: 440 }}>
          <Typography sx={{ fontFamily: MARCA.serif, fontWeight: 700, fontSize: 76, lineHeight: 0.95 }}>Navalha</Typography>
          <Box sx={{ width: 80, height: 3, bgcolor: MARCA.latao, my: 3 }} />
          <Typography sx={{ fontSize: 19, color: '#D8CBB8', lineHeight: 1.5 }}>Gestão de barbearia</Typography>
        </Box>
        <Typography sx={{ fontSize: 13, color: '#8C7F70' }}>© {new Date().getFullYear()} Navalha</Typography>
      </Box>
      <Box sx={{ display: 'grid', placeItems: 'center', p: 3 }}>
        <Box component="form" onSubmit={etapa ? (e: any) => { e.preventDefault(); segunda(() => api.post('/auth/login/codigo', { desafio: etapa.desafio, codigo }).then((r) => r.data)); } : f.handleSubmit} sx={{ width: '100%', maxWidth: 400 }}>
          <Stack spacing={1} mb={4}>
            <Box sx={{ display: { xs: 'grid', md: 'none' }, width: 52, height: 52, borderRadius: '50%', bgcolor: MARCA.cafe, color: MARCA.latao, placeItems: 'center', mb: 1 }}>
              <ContentCut />
            </Box>
            <Typography variant="h4">Navalha</Typography>
            <Typography color="text.secondary">Gestão de barbearia</Typography>
          </Stack>
          {etapa ? <Stack spacing={2}>
            {erro && <Alert severity="error">{erro}</Alert>}
            <Typography>Digite o código do seu aplicativo autenticador, ou um código de recuperação.</Typography>
            <TextField label="Código" autoFocus required autoComplete="one-time-code" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
            <Button type="submit" variant="contained" size="large" disabled={enviando} sx={{ py: 1.4 }}>Confirmar</Button>
            {etapa.passkey && temPasskey() && <Button variant="outlined" size="large" disabled={enviando} onClick={() => segunda(() => entrarComPasskey(etapa.desafio))}>Usar passkey</Button>}
            <Button onClick={() => { setEtapa(null); setErro(''); }}>Voltar</Button>
          </Stack> : <Stack spacing={2}>
            {erro && <Alert severity="error">{erro}</Alert>}
            <TextField label="E-mail" name="email" autoComplete="username" value={f.values.email} onChange={f.handleChange} onBlur={f.handleBlur}
              error={f.touched.email && !!f.errors.email} helperText={f.touched.email && f.errors.email} />
            <TextField label="Senha" name="senha" type="password" autoComplete="current-password" value={f.values.senha} onChange={f.handleChange}
              onBlur={f.handleBlur} error={f.touched.senha && !!f.errors.senha} helperText={f.touched.senha && f.errors.senha} />
            <Button type="submit" variant="contained" size="large" disabled={f.isSubmitting} sx={{ py: 1.4 }}>Entrar</Button>
            <Typography textAlign="center">Ainda não usa o Navalha? <Link component={RouterLink} to="/planos">Teste grátis por 48 horas</Link></Typography>
          </Stack>}
        </Box>
      </Box>
    </Box>
  );
}
