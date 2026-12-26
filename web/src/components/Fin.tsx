import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Box, Button, ButtonGroup, Card, Divider, IconButton, InputAdornment, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow,
  TextField, Tooltip, Typography,
} from '@mui/material';
import AddBox from '@mui/icons-material/AddBox';
import CheckBox from '@mui/icons-material/CheckBox';
import EditNote from '@mui/icons-material/EditOutlined';
import Visibility from '@mui/icons-material/Visibility';
import DeleteOutline from '@mui/icons-material/Delete';
import Refresh from '@mui/icons-material/Refresh';
import Description from '@mui/icons-material/Description';
import Info from '@mui/icons-material/Info';
import KeyboardDoubleArrowLeft from '@mui/icons-material/KeyboardDoubleArrowLeft';
import KeyboardDoubleArrowRight from '@mui/icons-material/KeyboardDoubleArrowRight';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import ArrowBack from '@mui/icons-material/ArrowBack';
import { baixarCSV } from './Secao';

export const COR = { verde: '#2E7D5B', verdeEsc: '#24654A', azul: 'var(--nv-primaria)', azulEsc: 'var(--nv-primaria-escura)', rosa: '#B23A3A', rosaEsc: '#8F2C2C', laranja: '#B9783A', lilas: '#C2915E', texto: '#78624A' };

const quadrado = (bg: string, hover: string) => ({ bgcolor: bg, color: '#fff', borderRadius: '50%', width: 42, height: 42, boxShadow: 'inset 0 -2px 0 rgba(0,0,0,.2)', '&:hover': { bgcolor: hover } });

export function BotaoNovo({ onClick, children = 'Novo' }: { onClick: () => void; children?: ReactNode }) {
  return <Button variant="contained" size="large" startIcon={<AddBox />} onClick={onClick} sx={{ bgcolor: COR.azul, px: 2.5, py: 1.3 }}>{children}</Button>;
}

export function BotaoFiltrar({ onClick, children = 'Filtrar', type }: { onClick?: () => void; children?: ReactNode; type?: 'submit' }) {
  return (
    <Button variant="contained" type={type} onClick={onClick} startIcon={<CheckBox />}
      sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc }, minHeight: 64, px: 4, fontSize: 17 }}>{children}</Button>
  );
}

/** Ícone de informação usado no fim dos campos. */
export function Dica({ texto }: { texto: string }) {
  return (
    <InputAdornment position="end">
      <Tooltip title={texto} arrow><Info sx={{ fontSize: 20, color: '#241D18', cursor: 'help' }} /></Tooltip>
    </InputAdornment>
  );
}

export function Nada() {
  return <Typography align="center" sx={{ color: COR.texto, fontFamily: 'Fraunces, Georgia, serif', fontSize: 27, fontWeight: 500, py: 3 }}>Nenhum resultado!</Typography>;
}

/** Cartão de total ("Vencido R$ 0,00"). */
export function CardTotal({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <Card sx={{ p: { xs: 2.5, sm: 4, lg: 3, xl: 4 }, minHeight: { xs: 0, sm: 180 }, boxShadow: '0 4px 14px rgba(82,63,105,.08)', borderBottom: '3px solid #F2ECE5' }}>
      <Typography sx={{ color: COR.texto, fontSize: 19, fontFamily: 'Fraunces, Georgia, serif' }}>{titulo}</Typography>
      <Typography sx={{ color: COR.texto, fontSize: { xs: 28, lg: 26, xl: 32 }, fontWeight: 700, fontFamily: 'Fraunces, Georgia, serif', mt: 0.5 }}>{valor}</Typography>
    </Card>
  );
}

export function Opcoes({ editar, ver, excluir, extra }: { editar?: () => void; ver?: () => void; excluir?: () => void; extra?: ReactNode }) {
  return (
    <Stack direction="row" spacing={1.5} sx={{ whiteSpace: 'nowrap' }}>
      {extra}
      {editar && <Tooltip title="Editar"><IconButton onClick={editar} sx={quadrado(COR.verde, COR.verdeEsc)}><EditNote /></IconButton></Tooltip>}
      {ver && <Tooltip title="Visualizar"><IconButton onClick={ver} sx={quadrado(COR.azul, COR.azulEsc)}><Visibility /></IconButton></Tooltip>}
      {excluir && <Tooltip title="Excluir"><IconButton onClick={excluir} sx={quadrado(COR.rosa, COR.rosaEsc)}><DeleteOutline /></IconButton></Tooltip>}
    </Stack>
  );
}
export const botaoQuadrado = quadrado;

export type Coluna<T> = { titulo: string; valor: (l: T) => string | number; render?: (l: T) => ReactNode; largura?: number | string };

/** Tabela "Registros Ativos": busca, CSV, atualizar e paginação "Mostrando X até Y de N registros". */
export function TabelaRegistros<T extends { id: number | string }>({ colunas, linhas, nomeCsv, carregar, opcoes, busca = true, vazio }: {
  colunas: Coluna<T>[]; linhas: T[]; nomeCsv: string; carregar: () => void; opcoes?: (l: T) => ReactNode; busca?: boolean; vazio?: ReactNode;
}) {
  const [q, setQ] = useState('');
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(10);
  const filtradas = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? linhas.filter((l) => colunas.some((c) => String(c.valor(l) ?? '').toLowerCase().includes(t))) : linhas;
  }, [q, linhas, colunas]);
  const paginas = Math.max(1, Math.ceil(filtradas.length / porPagina));
  useEffect(() => { if (pagina > paginas) setPagina(paginas); }, [pagina, paginas]);
  const ini = (pagina - 1) * porPagina;
  const vis = filtradas.slice(ini, ini + porPagina);
  const nums = Array.from({ length: paginas }, (_, i) => i + 1).filter((n) => Math.abs(n - pagina) <= 2);
  const cab = [...colunas.map((c) => c.titulo), ...(opcoes ? ['Opções'] : [])];
  const seta = { color: '#B5B5C3', minWidth: 36 };

  return (
    <Box>
      {busca && (
        <Stack direction="row" justifyContent="flex-end" mb={3}>
          <TextField size="small" placeholder="Pesquise..." value={q} onChange={(e) => { setQ(e.target.value); setPagina(1); }} sx={{ width: 275, flexShrink: 1, mr: 0.5 }} />
          <ButtonGroup variant="contained" sx={{ '& .MuiButton-root': { bgcolor: COR.azul } }}>
            <Button startIcon={<Description />} onClick={() => baixarCSV(nomeCsv, colunas.map((c) => c.titulo), filtradas.map((l) => colunas.map((c) => c.valor(l))))}>CSV</Button>
            <Button onClick={carregar} aria-label="Atualizar"><Refresh /></Button>
          </ButtonGroup>
        </Stack>
      )}
      {!filtradas.length && vazio ? vazio : (
        <Box sx={{ border: '1px solid #F3EFEB', borderRadius: 1.5, overflowX: 'auto' }}>
          <Table>
            <TableHead>
              <TableRow>{cab.map((h, i) => <TableCell key={h} sx={{ fontWeight: 600, py: 3, width: i < colunas.length ? colunas[i].largura : undefined, borderRight: i < cab.length - 1 ? '1px solid #F3EFEB' : 0 }}>{h}</TableCell>)}</TableRow>
            </TableHead>
            <TableBody>
              {vis.map((l, i) => (
                <TableRow key={l.id} sx={{ bgcolor: i % 2 ? '#FAF9F7' : undefined }}>
                  {colunas.map((c, j) => <TableCell key={c.titulo} sx={{ borderRight: '1px solid #F3EFEB', py: 1.2 }}>{c.render ? c.render(l) : c.valor(l)}</TableCell>)}
                  {opcoes && <TableCell sx={{ py: 1.2 }}>{opcoes(l)}</TableCell>}
                </TableRow>
              ))}
              {!vis.length && <TableRow><TableCell colSpan={cab.length} align="center" sx={{ py: 4 }}>Nenhum registro encontrado.</TableCell></TableRow>}
            </TableBody>
          </Table>
          <Divider />
          <Stack direction="row" alignItems="center" justifyContent="center" spacing={1} sx={{ py: 1.5, flexWrap: 'wrap' }}>
            <Button sx={seta} disabled={pagina === 1} onClick={() => setPagina(1)}><KeyboardDoubleArrowLeft fontSize="small" /></Button>
            <Button sx={seta} disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}><ChevronLeft fontSize="small" /></Button>
            {nums.map((n) => (
              <Button key={n} variant={n === pagina ? 'contained' : 'text'} onClick={() => setPagina(n)}
                sx={{ minWidth: 38, height: 38, ...(n === pagina ? { bgcolor: COR.azul } : { color: 'text.secondary' }) }}>{n}</Button>
            ))}
            <Button sx={seta} disabled={pagina === paginas} onClick={() => setPagina(pagina + 1)}><ChevronRight fontSize="small" /></Button>
            <Button sx={seta} disabled={pagina === paginas} onClick={() => setPagina(paginas)}><KeyboardDoubleArrowRight fontSize="small" /></Button>
            <Typography sx={{ px: 1.5 }}>
              {filtradas.length ? `Mostrando ${ini + 1} até ${Math.min(ini + porPagina, filtradas.length)} de ${filtradas.length} registros` : 'Mostrando 0 registros'}
            </Typography>
            <TextField select size="small" value={porPagina} onChange={(e) => { setPorPagina(Number(e.target.value)); setPagina(1); }} sx={{ width: 76 }}>
              {[10, 25, 50, 100].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
            </TextField>
          </Stack>
        </Box>
      )}
    </Box>
  );
}

/** Rodapé dos formulários: Voltar (rosa) e Enviar (verde). */
export function RodapeForm({ voltar, enviando, textoEnviar = 'Enviar', onEnviar }: { voltar: () => void; enviando?: boolean; textoEnviar?: string; onEnviar?: () => void }) {
  return (
    <Card sx={{ p: { xs: 2, md: 3.5 } }}>
      <Stack direction="row" justifyContent="space-between" spacing={1}>
        <Button variant="contained" size="large" startIcon={<ArrowBack />} onClick={voltar}
          sx={{ bgcolor: COR.rosa, '&:hover': { bgcolor: COR.rosaEsc }, px: 3, py: 1.3, fontSize: 17 }}>Voltar</Button>
        <Button variant="contained" size="large" type={onEnviar ? 'button' : 'submit'} onClick={onEnviar} startIcon={<CheckBox />} disabled={enviando}
          sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc }, px: 3, py: 1.3, fontSize: 17 }}>{textoEnviar}</Button>
      </Stack>
    </Card>
  );
}

/** Cartão escuro dos totalizadores ("Totalizado geral R$ 0,00"). */
export function CardEscuro({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <Box className="nao-inverter" sx={{ bgcolor: '#353A40', color: '#fff', borderRadius: 0.5, px: 2, py: 1.5, minHeight: 72 }}>
      <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 600, fontSize: 19 }}>{titulo}</Typography>
      <Typography sx={{ fontSize: 14 }}>{valor}</Typography>
    </Box>
  );
}

/** Data e hora "dd/mm/aaaa hh:mm". */
export const dataHoraBR = (s?: string) => (s ? `${s.slice(0, 10).split('-').reverse().join('/')} ${s.slice(11, 16)}` : '');
