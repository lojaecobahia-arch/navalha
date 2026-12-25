import { useState, type FormEvent } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { api, erroMsg, toast } from '../api';
import { entrar, useAppDispatch, useAppSelector } from '../store';

/** Troca do e-mail e da senha de quem está logado. */
export default function MeuAcesso({ onClose }: { onClose: () => void }) {
  const user = useAppSelector((s) => s.auth.user);
  const dispatch = useAppDispatch();
  const [f, setF] = useState({ email: user?.email || '', senha_atual: '', nova_senha: '', repetir: '' });
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const campo = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }), fullWidth: true });

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (f.nova_senha !== f.repetir) return setErro('A nova senha e a repetição estão diferentes.');
    setErro(''); setSalvando(true);
    try {
      const r = await api.put('/auth/acesso', { email: f.email, senha_atual: f.senha_atual, nova_senha: f.nova_senha });
      dispatch(entrar(r.data));
      toast('Acesso atualizado');
      onClose();
    } catch (err) { setErro(erroMsg(err)); } finally { setSalvando(false); }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <form onSubmit={salvar}>
        <DialogTitle>Meu login e senha</DialogTitle>
        <DialogContent>
          <Stack spacing={2} pt={1}>
            <TextField label="E-mail de login" type="email" required autoComplete="username" {...campo('email')} />
            <TextField label="Senha atual" type="password" required autoComplete="current-password" {...campo('senha_atual')} />
            <TextField label="Nova senha" type="password" autoComplete="new-password" helperText="Pelo menos 8 caracteres. Deixe em branco para trocar só o e-mail." {...campo('nova_senha')} />
            <TextField label="Repita a nova senha" type="password" autoComplete="new-password" {...campo('repetir')} />
            {erro && <Alert severity="error">{erro}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={salvando}>Salvar</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
