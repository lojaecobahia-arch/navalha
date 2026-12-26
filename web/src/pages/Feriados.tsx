import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import moment from 'moment';
import { Divider, Grid, MenuItem, TextField, Tooltip } from '@mui/material';
import Info from '@mui/icons-material/Info';
import Secao from '../components/Secao';
import { BotaoNovo, Opcoes, RodapeForm, TabelaRegistros } from '../components/Fin';
import { api, alertaErro, confirmar, dataBR, toast } from '../api';

export default function Feriados() {
  const nav = useNavigate();
  const [lista, setLista] = useState<any[]>([]);
  const carregar = useCallback(() => { api.get('/feriados').then((r) => setLista(r.data)).catch(alertaErro); }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const excluir = async (h: any) => {
    if (!(await confirmar('Excluir horário de feriado?', `${h.nome} · ${dataBR(h.dia)}`))) return;
    try { await api.delete(`/feriados/${h.id}`); toast('Excluído'); carregar(); } catch (e) { alertaErro(e); }
  };

  return (
    <Secao titulo="Registros Ativos" sub="Horários de feriado no sistema.">
      <BotaoNovo onClick={() => nav('/agenda/feriados/novo')} />
      <Divider sx={{ my: 3, borderStyle: 'dashed' }} />
      <TabelaRegistros nomeCsv="feriados.csv" linhas={lista} carregar={carregar}
        colunas={[
          { titulo: 'ID', valor: (h) => h.id }, { titulo: 'Nome', valor: (h) => h.nome }, { titulo: 'Dia', valor: (h) => dataBR(h.dia) }, { titulo: 'Filial', valor: (h) => h.filial },
          { titulo: 'Início', valor: (h) => (h.status === 'fechado' ? 'Fechado' : h.inicio) }, { titulo: 'Fim', valor: (h) => (h.status === 'fechado' ? 'Fechado' : h.fim) },
        ]}
        opcoes={(h) => <Opcoes editar={() => nav(`/agenda/feriados/editar/${h.id}`)} excluir={() => excluir(h)} />} />
    </Secao>
  );
}

/** Criar ou editar horário de feriado. */
export function FeriadoForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const [filiais, setFiliais] = useState<any[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [f, setF] = useState<any>(id ? null : { nome: '', dia: moment().format('YYYY-MM-DD'), status: 'aberto', inicio: '08:00', fim: '18:00', filial_id: '' });
  const voltar = () => nav('/agenda/feriados');

  useEffect(() => { api.get('/cadastros/filiais').then((r) => setFiliais(r.data)).catch(alertaErro); }, []);
  useEffect(() => {
    if (!id) return;
    api.get('/feriados').then((r) => {
      const h = r.data.find((x: any) => x.id === Number(id));
      if (h) setF(h); else { alertaErro({ message: 'Horário de feriado não encontrado.' }); voltar(); }
    }).catch(alertaErro);
  }, [id]);
  if (!f) return null;

  const campo = (k: string) => ({ fullWidth: true, required: true, value: f[k], onChange: (e: any) => setF({ ...f, [k]: e.target.value }) });
  const fechado = f.status === 'fechado';
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!fechado && f.fim <= f.inicio) return alertaErro({ message: 'A hora fim deve ser depois da hora início.' });
    setEnviando(true);
    try {
      const { data } = id ? await api.put(`/feriados/${id}`, f) : await api.post('/feriados', f);
      if (data.fora) toast(`Salvo. Atenção: ${data.fora} agendamento(s) deste dia ficaram fora do horário.`, 'info');
      else toast(id ? 'Horário de feriado atualizado' : 'Horário de feriado cadastrado');
      voltar();
    } catch (x) { alertaErro(x); setEnviando(false); }
  };
  const encolhe = { inputLabel: { shrink: true } };

  return (
    <form onSubmit={enviar}>
      <Secao titulo="Dados" sub={<>Preencha todos os campos obrigatórios. <Tooltip arrow title="No status Aberto, a filial só recebe agendamentos entre a hora início e a hora fim. No Fechado, não recebe nenhum neste dia."><Info sx={{ fontSize: 20, cursor: 'help', verticalAlign: 'text-bottom', color: 'text.primary' }} /></Tooltip></>}>
        <Grid container spacing={3} sx={{ py: 2 }}>
          <Grid size={{ xs: 12, md: 6 }}><TextField label="Nome" {...campo('nome')} slotProps={{ htmlInput: { minLength: 2, maxLength: 80 } }} /></Grid>
          <Grid size={{ xs: 12, md: 2 }}><TextField type="date" label="Dia" {...campo('dia')} slotProps={encolhe} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField select label="Status" {...campo('status')}><MenuItem value="aberto">Aberto</MenuItem><MenuItem value="fechado">Fechado</MenuItem></TextField></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField type="time" label="Hora início" {...campo('inicio')} disabled={fechado} slotProps={encolhe} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField type="time" label="Hora fim" {...campo('fim')} disabled={fechado} slotProps={encolhe} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField select label="Filial" {...campo('filial_id')}>{filiais.map((x) => <MenuItem key={x.id} value={x.id}>{x.nome}</MenuItem>)}</TextField></Grid>
        </Grid>
      </Secao>
      <RodapeForm voltar={voltar} enviando={enviando} />
    </form>
  );
}
