import type { ReactNode } from 'react';
import { Box, Card, Divider, Stack, Typography } from '@mui/material';

/** Cartão de seção no estilo "Título  subtítulo" usado nas telas de cadastro. */
export default function Secao({ titulo, sub, children, acoes }: { titulo: string; sub?: ReactNode; children: ReactNode; acoes?: ReactNode }) {
  return (
    <Card sx={{ mb: 3 }}>
      <Stack direction="row" alignItems="baseline" flexWrap="wrap" useFlexGap spacing={1} sx={{ px: { xs: 2, md: 4 }, py: { xs: 2, md: 3 } }}>
        <Typography variant="h6" fontWeight={500}>{titulo}</Typography>
        {sub && <Typography color="text.secondary">{sub}</Typography>}
        <Box flex={1} />
        {acoes}
      </Stack>
      <Divider />
      <Box sx={{ p: { xs: 2, md: 4 } }}>{children}</Box>
    </Card>
  );
}

export function baixarCSV(nome: string, cab: string[], linhas: (string | number)[][]) {
  const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + [cab, ...linhas].map((l) => l.map(esc).join(';')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = nome;
  a.click();
  URL.revokeObjectURL(a.href);
}
