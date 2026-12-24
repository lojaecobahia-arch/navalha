import { useCallback, useEffect, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Checkbox, Divider, Table, TableBody, TableCell, TableHead, TableRow, Card, Stack } from '@mui/material';
import DragHandle from '@mui/icons-material/DragHandle';
import CheckBox from '@mui/icons-material/CheckBox';
import Secao from '../components/Secao';
import { BotaoNovo, COR, dataHoraBR, Opcoes, TabelaRegistros } from '../components/Fin';
import { api, alertaErro, confirmar, toast } from '../api';

/** Listagem de plano. */
export default function Planos() {
  const nav = useNavigate();
  const [linhas, setLinhas] = useState<any[]>([]);
  const carregar = useCallback(() => { api.get('/planos').then((r) => setLinhas(r.data)).catch(alertaErro); }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const excluir = async (p: any) => {
    if (!(await confirmar('Excluir este plano?', p.nome))) return;
    try { await api.delete(`/planos/${p.id}`); toast('Plano excluído'); carregar(); } catch (e) { alertaErro(e); }
  };
  return (
    <Secao titulo="Registros Ativos" sub="Planos do sistema.">
      <Box mb={3}><BotaoNovo onClick={() => nav('/assinaturas/planos/novo')} /></Box>
      <Divider sx={{ mb: 3 }} />
      <TabelaRegistros
        nomeCsv="planos.csv" carregar={carregar} linhas={linhas}
        colunas={[
          { titulo: 'ID', valor: (p) => p.id, largura: 110 },
          { titulo: 'Nome', valor: (p) => p.nome },
          { titulo: 'Criado em', valor: (p) => dataHoraBR(p.criado_em) },
          { titulo: 'Atualizado em', valor: (p) => dataHoraBR(p.atualizado_em) },
        ]}
        opcoes={(p) => <Opcoes editar={() => nav(`/assinaturas/planos/editar/${p.id}`)} excluir={() => excluir(p)} />}
      />
    </Secao>
  );
}

/** Exibição de planos: ordem em que aparecem para o cliente e selo "Mais vendido". */
export function ExibicaoPlanos() {
  const [itens, setItens] = useState<any[]>([]);
  const [arrastando, setArrastando] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { api.get('/planos/exibicao').then((r) => setItens(r.data)).catch(alertaErro); }, []);

  const soltar = (alvo: number) => (e: DragEvent) => {
    e.preventDefault();
    if (arrastando === null || arrastando === alvo) return;
    const n = [...itens];
    const [m] = n.splice(arrastando, 1);
    n.splice(alvo, 0, m);
    setItens(n);
    setArrastando(alvo);
  };
  const salvar = async () => {
    setSalvando(true);
    try { await api.put('/planos/exibicao', { itens }); toast('Exibição salva'); } catch (e) { alertaErro(e); } finally { setSalvando(false); }
  };

  return (
    <Box>
      <Secao titulo="Registros Ativos" sub="Planos do sistema.">
        <Box sx={{ border: '1px solid #F3EFEB' }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: 40, borderRight: '1px solid #F3EFEB' }} />
                <TableCell sx={{ fontWeight: 600, borderRight: '1px solid #F3EFEB' }}>Nome</TableCell>
                <TableCell sx={{ fontWeight: 600, width: '35%' }}>Mais vendido</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {itens.map((p, i) => (
                <TableRow key={p.id} draggable onDragStart={() => setArrastando(i)} onDragEnd={() => setArrastando(null)}
                  onDragOver={soltar(i)} onDrop={(e) => e.preventDefault()}
                  sx={{ bgcolor: arrastando === i ? '#F5ECDF' : i % 2 ? '#FAF9F7' : undefined, cursor: 'grab' }}>
                  <TableCell sx={{ borderRight: '1px solid #F3EFEB', color: 'text.secondary' }}><DragHandle fontSize="small" /></TableCell>
                  <TableCell sx={{ borderRight: '1px solid #F3EFEB' }}>{p.nome}</TableCell>
                  <TableCell>
                    <Checkbox checked={!!p.mais_vendido} onChange={(e) => setItens(itens.map((x) => (x.id === p.id ? { ...x, mais_vendido: e.target.checked ? 1 : 0 } : x)))} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Secao>
      <Card sx={{ p: 3.5 }}>
        <Stack direction="row" justifyContent="flex-end">
          <Button variant="contained" size="large" startIcon={<CheckBox />} onClick={salvar} disabled={salvando}
            sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc }, px: 3, py: 1.3, fontSize: 17 }}>Salvar</Button>
        </Stack>
      </Card>
    </Box>
  );
}
