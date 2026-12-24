/** Cálculo do Pote: parte da receita das assinaturas dividida entre os profissionais pelas fichas
 *  (cada serviço de assinante finalizado vale as fichas do serviço). Usado pelo Pote, pelo Faturamento e pelo seed. */
type Conn = { prepare(sql: string): { all(...p: any[]): unknown[]; get(...p: any[]): unknown } };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Fichas de cada serviço pelo nome (o agendamento guarda os nomes separados por vírgula). */
export function mapaFichas(db: Conn): Record<string, number> {
  const m: Record<string, number> = {};
  for (const s of db.prepare('SELECT nome, COALESCE(fichas, duracao_min) f FROM servicos').all() as any[]) m[s.nome] = Number(s.f) || 0;
  return m;
}
export const fichasDe = (servicos: string, mapa: Record<string, number>) =>
  String(servicos || '').split(',').map((x) => x.trim()).filter(Boolean).reduce((s, n) => s + (mapa[n] ?? 0), 0);

export type Ajuste = { filial_id: number; tipo: 'soma' | 'subtracao'; valor: number; descricao: string; usuario?: string; em?: string };

export function calcularPote(db: Conn, de: string, ate: string, pct: number, filial?: number | null, ajustes: Ajuste[] = []) {
  const mapa = mapaFichas(db);
  const filiais = (db.prepare('SELECT id, nome FROM filiais ORDER BY id').all() as any[]).filter((f) => !filial || f.id === filial);
  const unidades: any[] = [];
  const profissionais: any[] = [];
  for (const f of filiais) {
    const rec = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(valor), 0) v FROM transacoes WHERE tipo = 'assinatura' AND filial_id = ? AND data BETWEEN ? AND ?`)
      .get(f.id, de, ate) as any;
    const aj = ajustes.filter((a) => a.filial_id === f.id).reduce((s, a) => s + (a.tipo === 'soma' ? a.valor : -a.valor), 0);
    const base = Math.max(0, r2(rec.v + aj));
    const pote = r2(base * pct / 100);
    const ags = db.prepare(`SELECT a.profissional_id, p.nome, a.servicos FROM agendamentos a JOIN profissionais p ON p.id = a.profissional_id
      WHERE a.filial_id = ? AND a.com_plano = 1 AND a.status = 'finalizado' AND substr(a.inicio, 1, 10) BETWEEN ? AND ?`).all(f.id, de, ate) as any[];
    const porProf: Record<number, any> = {};
    for (const a of ags) {
      const p = (porProf[a.profissional_id] ||= { filial_id: f.id, profissional_id: a.profissional_id, nome: a.nome, servicos: 0, fichas: 0 });
      p.servicos += 1;
      p.fichas += fichasDe(a.servicos, mapa);
    }
    const fichas = Object.values(porProf).reduce((s: number, p: any) => s + p.fichas, 0);
    const lista = Object.values(porProf).sort((a: any, b: any) => b.fichas - a.fichas).map((p: any) => {
      const part = fichas ? p.fichas / fichas : 0;
      const comissao = r2(pote * part);
      return { ...p, part_fichas: r2(part * 100), receita_bruta: r2(rec.v * part), receita_considerada: r2(base * part),
        a_cada_100: fichas ? r2(pote / fichas * 100) : 0, comissao, fica: r2(base * part - comissao) };
    });
    profissionais.push(...lista);
    unidades.push({ filial_id: f.id, filial: f.nome, assinantes_pagantes: rec.n, receita: r2(rec.v), ajustes: r2(aj), base, pote, diferenciada: 0,
      pago: pote, fica: r2(base - pote), margem: base ? r2((base - pote) / base * 100) : 0, fichas,
      servicos: ags.length, a_cada_100: fichas ? r2(pote / fichas * 100) : 0 });
  }
  const soma = (k: string) => r2(unidades.reduce((s, u) => s + u[k], 0));
  const fichas = unidades.reduce((s, u) => s + u.fichas, 0);
  const total = { assinantes_pagantes: soma('assinantes_pagantes'), receita: soma('receita'), ajustes: soma('ajustes'), base: soma('base'),
    pote: soma('pote'), diferenciada: 0, pago: soma('pago'), fica: soma('fica'), fichas, servicos: unidades.reduce((s, u) => s + u.servicos, 0),
    margem: soma('base') ? r2(soma('fica') / soma('base') * 100) : 0, a_cada_100: fichas ? r2(soma('pote') / fichas * 100) : 0 };
  return { de, ate, pct, unidades, profissionais, total };
}
