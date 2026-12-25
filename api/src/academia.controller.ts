import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { Public } from './auth';
import { DB_FILE } from './db';
import { Db } from './db';
import { addDays, agoraLocal, ymd } from './util';

/** Academia: trilhas e aulas para o dono e a equipe. Progresso por pessoa: 'u:<usuário>' ou 'p:<profissional>'. */
@Controller('academia')
export class AcademiaController {
  constructor(private db: Db) {}

  private pessoa = (req: any) => `u:${req.user?.id ?? 0}`;

  /** Cartões das trilhas com o progresso da pessoa. */
  private cartoes(req: any, where = 't.publicada = 1', ...p: any[]) {
    const pes = this.pessoa(req);
    const uid = req.user?.id ?? 0;
    return this.db.all<any>(
      `SELECT t.*, (SELECT COUNT(*) FROM academia_aulas a WHERE a.trilha_id = t.id) aulas,
              (SELECT COALESCE(SUM(duracao_seg), 0) FROM academia_aulas a WHERE a.trilha_id = t.id) duracao,
              (SELECT COUNT(*) FROM academia_progresso g JOIN academia_aulas a ON a.id = g.aula_id WHERE a.trilha_id = t.id AND g.pessoa = ? AND g.concluida = 1) concluidas,
              (SELECT COUNT(*) FROM academia_progresso g JOIN academia_aulas a ON a.id = g.aula_id WHERE a.trilha_id = t.id AND g.pessoa = ?) iniciadas,
              (SELECT COUNT(*) FROM academia_favoritos f WHERE f.trilha_id = t.id AND f.usuario_id = ?) favorito,
              (SELECT ROUND(AVG(nota), 1) FROM academia_avaliacoes v WHERE v.trilha_id = t.id) nota,
              (SELECT COUNT(*) FROM academia_avaliacoes v WHERE v.trilha_id = t.id) avaliacoes
       FROM academia_trilhas t WHERE ${where} ORDER BY t.ordem`, pes, pes, uid, ...p)
      .map((t) => ({ ...t, favorito: !!t.favorito, bloqueada: !!t.bloqueada, ao_vivo: !!t.ao_vivo, avulso: !!t.avulso,
        pct: t.aulas ? Math.round(t.concluidas / t.aulas * 100) : 0,
        status: t.aulas && t.concluidas >= t.aulas ? 'concluida' : t.iniciadas ? 'em_andamento' : 'nao_iniciada' }));
  }

  private categorias(cartoes: any[]) {
    const m: Record<string, any> = {};
    for (const t of cartoes.filter((x) => !x.avulso)) {
      const c = (m[t.categoria] ||= { nome: t.categoria, cor: t.cor, trilhas: 0, aulas: 0, iniciadas: 0, bloqueadas: 0, lista: [] as any[] });
      c.trilhas++; c.aulas += t.aulas; c.lista.push(t);
      if (t.status !== 'nao_iniciada') c.iniciadas++;
      if (t.bloqueada) c.bloqueadas++;
    }
    return Object.values(m).map((c: any) => ({ ...c, tudo_liberado: c.bloqueadas === 0 }));
  }

  @Get('inicio')
  inicio(@Req() req: any) {
    const pes = this.pessoa(req);
    const cartoes = this.cartoes(req);
    const ult = this.db.get<any>(`SELECT g.*, a.titulo aula, a.duracao_seg, a.trilha_id, a.ordem FROM academia_progresso g JOIN academia_aulas a ON a.id = g.aula_id
      WHERE g.pessoa = ? ORDER BY g.concluida, g.atualizado_em DESC LIMIT 1`, pes);
    let continuar: any = null;
    if (ult) {
      const t = cartoes.find((x) => x.id === ult.trilha_id);
      // Se a última foi concluída, segue para a próxima aula não concluída da trilha
      const aula = ult.concluida ? this.db.get<any>(`SELECT a.* FROM academia_aulas a WHERE a.trilha_id = ? AND a.id NOT IN
          (SELECT aula_id FROM academia_progresso WHERE pessoa = ? AND concluida = 1) ORDER BY a.ordem LIMIT 1`, ult.trilha_id, pes)
        : { id: ult.aula_id, titulo: ult.aula, duracao_seg: ult.duracao_seg, ordem: ult.ordem };
      if (t && aula) continuar = { trilha: t, aula, segundos: ult.concluida ? 0 : ult.segundos };
    }
    return { continuar, equipe: this.equipe('30'), trilhas: cartoes.filter((t) => !t.avulso), categorias: this.categorias(cartoes),
      avulsos: cartoes.filter((t) => t.avulso), favoritos: cartoes.filter((t) => t.favorito).length };
  }

  @Get('busca')
  busca(@Req() req: any, @Query('q') q = '') {
    const like = `%${q.trim()}%`;
    if (q.trim().length < 2) return { trilhas: [], aulas: [] };
    return {
      trilhas: this.cartoes(req, 't.publicada = 1 AND (t.titulo LIKE ? OR t.categoria LIKE ? OR t.autor LIKE ?)', like, like, like),
      aulas: this.db.all(`SELECT a.id, a.titulo, a.ordem, a.trilha_id, t.titulo trilha FROM academia_aulas a JOIN academia_trilhas t ON t.id = a.trilha_id
                          WHERE t.publicada = 1 AND a.titulo LIKE ? ORDER BY t.ordem, a.ordem LIMIT 20`, like),
    };
  }

  @Get('catalogo')
  catalogo(@Req() req: any) {
    const cartoes = this.cartoes(req);
    return { categorias: this.categorias(cartoes), trilhas: cartoes.filter((t) => !t.avulso).length,
      aulas: cartoes.filter((t) => !t.avulso).reduce((s, t) => s + t.aulas, 0) };
  }

  @Get('favoritos')
  favoritos(@Req() req: any) {
    return this.cartoes(req).filter((t) => t.favorito);
  }

  @Get('trilhas/:id')
  trilha(@Param('id') id: string, @Req() req: any) {
    // O administrador também abre rascunhos, para conferir antes de publicar
    const t = this.cartoes(req, req.user?.papel === 'admin' ? 't.id = ?' : 't.id = ? AND t.publicada = 1', Number(id))[0];
    if (!t) throw new NotFoundException('Trilha não encontrada.');
    const pes = this.pessoa(req);
    const aulas = this.db.all<any>(`SELECT a.*, g.segundos, g.concluida FROM academia_aulas a
      LEFT JOIN academia_progresso g ON g.aula_id = a.id AND g.pessoa = ? WHERE a.trilha_id = ? ORDER BY a.ordem`, pes, t.id)
      .map((a) => ({ ...a, concluida: !!a.concluida, segundos: a.segundos || 0 }));
    const proxima = aulas.find((a) => !a.concluida) || null;
    const dist = [5, 4, 3, 2, 1].map((n) => ({ nota: n, total: this.db.get<any>('SELECT COUNT(*) n FROM academia_avaliacoes WHERE trilha_id = ? AND nota = ?', t.id, n)!.n }));
    const minha = this.db.get<any>('SELECT nota, comentario FROM academia_avaliacoes WHERE trilha_id = ? AND usuario_id = ?', t.id, req.user?.id ?? 0);
    const modulos = [...new Set(aulas.map((a) => a.modulo))].map((m) => ({ nome: m, aulas: aulas.filter((a) => a.modulo === m) }));
    return { ...t, modulos, proxima, distribuicao: dist, minha_avaliacao: minha || null };
  }

  @Post('trilhas/:id/favorito')
  favoritar(@Param('id') id: string, @Req() req: any) {
    const uid = req.user?.id ?? 0;
    if (!this.db.get('SELECT 1 FROM academia_trilhas WHERE id = ?', Number(id))) throw new NotFoundException();
    const r = this.db.run('DELETE FROM academia_favoritos WHERE usuario_id = ? AND trilha_id = ?', uid, Number(id));
    if (!r.changes) this.db.run('INSERT INTO academia_favoritos (usuario_id, trilha_id) VALUES (?, ?)', uid, Number(id));
    return { favorito: !r.changes };
  }

  @Get('aulas/:id')
  aula(@Param('id') id: string, @Req() req: any) {
    const a = this.db.get<any>('SELECT * FROM academia_aulas WHERE id = ?', Number(id));
    if (!a) throw new NotFoundException('Aula não encontrada.');
    const t = this.trilha(String(a.trilha_id), req);
    const lista = t.modulos.flatMap((m: any) => m.aulas);
    const i = lista.findIndex((x: any) => x.id === a.id);
    return { aula: lista[i], trilha: t, anterior: lista[i - 1]?.id ?? null, proxima: lista[i + 1]?.id ?? null };
  }

  /** Link do vídeo da aula (YouTube, Vimeo, arquivo .mp4 ou vídeo enviado). Só o administrador. */
  @Put('aulas/:id')
  video(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    this.admin(req);
    const url = link(b?.video_url, 'vídeo');
    const r = this.db.run('UPDATE academia_aulas SET video_url = ? WHERE id = ?', url, Number(id));
    if (!r.changes) throw new NotFoundException();
    return { ok: true };
  }

  // ───────────── Gestão de conteúdo (administrador) ─────────────

  private admin(req: any) {
    if (req.user?.papel !== 'admin') throw new ForbiddenException('Só o administrador gerencia os cursos da Academia.');
  }

  /** Recebe um arquivo (vídeo, imagem ou PDF) como corpo bruto e guarda em data/academia. */
  @Post('admin/arquivos')
  async enviar(@Req() req: any, @Query('nome') nome = '') {
    this.admin(req);
    const ext = path.extname(String(nome)).toLowerCase();
    if (!EXTS[ext]) throw new BadRequestException('Envie vídeo (.mp4, .webm, .mov), imagem (.jpg, .png, .webp) ou PDF.');
    const tam = Number(req.headers['content-length'] || 0);
    if (tam > MAX) throw new BadRequestException('O arquivo passa de 2 GB.');
    fs.mkdirSync(PASTA, { recursive: true });
    const arquivo = `${randomUUID()}${ext}`;
    const destino = path.join(PASTA, arquivo);
    await new Promise<void>((ok, erro) => {
      let n = 0;
      const out = fs.createWriteStream(destino);
      req.on('data', (c: Buffer) => { n += c.length; if (n > MAX) { req.destroy(); out.destroy(); erro(new BadRequestException('O arquivo passa de 2 GB.')); } });
      req.on('error', erro);
      out.on('error', erro);
      out.on('finish', () => ok());
      req.pipe(out);
    }).catch((e) => { fs.rmSync(destino, { force: true }); throw e; });
    return { url: `/api/academia/arquivos/${arquivo}`, nome: String(nome), bytes: fs.statSync(destino).size };
  }

  /** Arquivos enviados. Público para o <video> e o <img> tocarem sem cabeçalho; o nome é um UUID. */
  @Public()
  @Get('arquivos/:arquivo')
  arquivo(@Param('arquivo') arquivo: string, @Res() res: any) {
    if (!/^[0-9a-f-]{36}\.[a-z0-9]{2,4}$/.test(arquivo)) throw new NotFoundException();
    const f = path.join(PASTA, arquivo);
    if (!fs.existsSync(f)) throw new NotFoundException();
    res.type(EXTS[path.extname(arquivo)] || 'application/octet-stream');
    res.sendFile(f, { maxAge: '7d' }); // aceita Range: o vídeo pode avançar e voltar
  }

  @Get('admin/trilhas')
  adminTrilhas(@Req() req: any) {
    this.admin(req);
    return this.db.all<any>(`SELECT t.*, (SELECT COUNT(*) FROM academia_aulas a WHERE a.trilha_id = t.id) aulas,
        (SELECT COUNT(*) FROM academia_aulas a WHERE a.trilha_id = t.id AND a.video_url IS NOT NULL) com_video,
        (SELECT COALESCE(SUM(duracao_seg), 0) FROM academia_aulas a WHERE a.trilha_id = t.id) duracao
      FROM academia_trilhas t ORDER BY t.ordem, t.id`).map((t) => ({ ...t, publicada: !!t.publicada, bloqueada: !!t.bloqueada, ao_vivo: !!t.ao_vivo, avulso: !!t.avulso }));
  }

  @Get('admin/trilhas/:id')
  adminTrilha(@Param('id') id: string, @Req() req: any) {
    this.admin(req);
    const t = this.db.get<any>('SELECT * FROM academia_trilhas WHERE id = ?', Number(id));
    if (!t) throw new NotFoundException('Trilha não encontrada.');
    return { ...t, publicada: !!t.publicada, bloqueada: !!t.bloqueada, ao_vivo: !!t.ao_vivo, avulso: !!t.avulso,
      aulas: this.db.all('SELECT * FROM academia_aulas WHERE trilha_id = ? ORDER BY ordem, id', t.id),
      categorias: this.db.all<any>('SELECT DISTINCT categoria FROM academia_trilhas ORDER BY categoria').map((c) => c.categoria) };
  }

  private dadosTrilha(b: any) {
    const titulo = String(b?.titulo || '').trim(), categoria = String(b?.categoria || '').trim(), autor = String(b?.autor || '').trim();
    if (!titulo) throw new BadRequestException('Informe o título da trilha.');
    if (!categoria) throw new BadRequestException('Informe a categoria.');
    if (!autor) throw new BadRequestException('Informe o autor.');
    const cor = /^#[0-9a-fA-F]{6}$/.test(b?.cor) ? b.cor : '#2F5BEA';
    return [titulo, categoria, autor, String(b?.autor_bio || '').trim() || null, String(b?.descricao || '').trim() || null, cor,
      link(b?.capa_url, 'capa'), b?.publicada === false ? 0 : 1, b?.ao_vivo ? 1 : 0, b?.avulso ? 1 : 0, b?.bloqueada ? 1 : 0];
  }

  @Post('admin/trilhas')
  criarTrilha(@Body() b: any, @Req() req: any) {
    this.admin(req);
    const ordem = (this.db.get<any>('SELECT COALESCE(MAX(ordem), 0) + 1 n FROM academia_trilhas')!.n);
    const r = this.db.run(`INSERT INTO academia_trilhas (titulo, categoria, autor, autor_bio, descricao, cor, capa_url, publicada, ao_vivo, avulso, bloqueada, ordem)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, ...this.dadosTrilha({ publicada: false, ...b }), ordem);
    return { id: Number(r.lastInsertRowid) };
  }

  @Put('admin/trilhas/:id')
  editarTrilha(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    this.admin(req);
    const r = this.db.run(`UPDATE academia_trilhas SET titulo = ?, categoria = ?, autor = ?, autor_bio = ?, descricao = ?, cor = ?, capa_url = ?, publicada = ?,
      ao_vivo = ?, avulso = ?, bloqueada = ? WHERE id = ?`, ...this.dadosTrilha(b), Number(id));
    if (!r.changes) throw new NotFoundException();
    return { ok: true };
  }

  @Put('admin/trilhas/:id/publicar')
  publicar(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    this.admin(req);
    if (b?.publicada && !this.db.get('SELECT 1 FROM academia_aulas WHERE trilha_id = ?', Number(id))) throw new BadRequestException('Cadastre ao menos uma aula antes de publicar.');
    this.db.run('UPDATE academia_trilhas SET publicada = ? WHERE id = ?', b?.publicada ? 1 : 0, Number(id));
    return { publicada: !!b?.publicada };
  }

  /** Sobe ou desce a trilha (direcao -1 ou 1) na ordem de exibição. */
  @Put('admin/trilhas/:id/mover')
  moverTrilha(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    this.admin(req);
    this.trocar('academia_trilhas', this.db.all<any>('SELECT id, ordem FROM academia_trilhas ORDER BY ordem, id'), Number(id), Number(b?.direcao));
    return { ok: true };
  }

  @Delete('admin/trilhas/:id')
  excluirTrilha(@Param('id') id: string, @Req() req: any) {
    this.admin(req);
    const aulas = this.db.all<any>('SELECT id, video_url, material_url FROM academia_aulas WHERE trilha_id = ?', Number(id));
    const t = this.db.get<any>('SELECT capa_url FROM academia_trilhas WHERE id = ?', Number(id));
    if (!t) throw new NotFoundException();
    this.db.tx(() => {
      for (const a of aulas) this.db.run('DELETE FROM academia_progresso WHERE aula_id = ?', a.id);
      this.db.run('DELETE FROM academia_aulas WHERE trilha_id = ?', Number(id));
      this.db.run('DELETE FROM academia_favoritos WHERE trilha_id = ?', Number(id));
      this.db.run('DELETE FROM academia_avaliacoes WHERE trilha_id = ?', Number(id));
      this.db.run("DELETE FROM academia_curadoria WHERE tipo = 'trilha' AND ref = ?", String(id));
      this.db.run('DELETE FROM academia_trilhas WHERE id = ?', Number(id));
    });
    apagar([t.capa_url, ...aulas.flatMap((a) => [a.video_url, a.material_url])]);
    return { ok: true };
  }

  private dadosAula(b: any) {
    const titulo = String(b?.titulo || '').trim();
    if (!titulo) throw new BadRequestException('Informe o título da aula.');
    const dur = Math.round(Number(b?.duracao_seg) || 0);
    if (dur < 1) throw new BadRequestException('Informe a duração da aula.');
    return [titulo, String(b?.modulo || '').trim() || 'Módulo 1', dur, link(b?.video_url, 'vídeo'), link(b?.material_url, 'material'), String(b?.resumo || '').trim() || null];
  }

  @Post('admin/trilhas/:id/aulas')
  criarAula(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    this.admin(req);
    if (!this.db.get('SELECT 1 FROM academia_trilhas WHERE id = ?', Number(id))) throw new NotFoundException();
    const ordem = this.db.get<any>('SELECT COALESCE(MAX(ordem), 0) + 1 n FROM academia_aulas WHERE trilha_id = ?', Number(id))!.n;
    const r = this.db.run('INSERT INTO academia_aulas (titulo, modulo, duracao_seg, video_url, material_url, resumo, trilha_id, ordem) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ...this.dadosAula(b), Number(id), ordem);
    return { id: Number(r.lastInsertRowid) };
  }

  @Put('admin/aulas/:id')
  editarAula(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    this.admin(req);
    const antes = this.db.get<any>('SELECT video_url, material_url FROM academia_aulas WHERE id = ?', Number(id));
    if (!antes) throw new NotFoundException();
    const d = this.dadosAula(b);
    this.db.run('UPDATE academia_aulas SET titulo = ?, modulo = ?, duracao_seg = ?, video_url = ?, material_url = ?, resumo = ? WHERE id = ?', ...d, Number(id));
    apagar([antes.video_url !== d[3] ? antes.video_url : null, antes.material_url !== d[4] ? antes.material_url : null]);
    return { ok: true };
  }

  @Put('admin/aulas/:id/mover')
  moverAula(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    this.admin(req);
    const a = this.db.get<any>('SELECT trilha_id FROM academia_aulas WHERE id = ?', Number(id));
    if (!a) throw new NotFoundException();
    this.trocar('academia_aulas', this.db.all<any>('SELECT id, ordem FROM academia_aulas WHERE trilha_id = ? ORDER BY ordem, id', a.trilha_id), Number(id), Number(b?.direcao));
    return { ok: true };
  }

  @Delete('admin/aulas/:id')
  excluirAula(@Param('id') id: string, @Req() req: any) {
    this.admin(req);
    const a = this.db.get<any>('SELECT * FROM academia_aulas WHERE id = ?', Number(id));
    if (!a) throw new NotFoundException();
    this.db.tx(() => {
      this.db.run('DELETE FROM academia_progresso WHERE aula_id = ?', a.id);
      this.db.run("DELETE FROM academia_curadoria WHERE tipo = 'aula' AND ref = ?", String(a.id));
      this.db.run('DELETE FROM academia_aulas WHERE id = ?', a.id);
    });
    apagar([a.video_url, a.material_url]);
    return { ok: true };
  }

  /** Renumera a lista e troca o item com o vizinho. */
  private trocar(tabela: string, lista: any[], id: number, dir: number) {
    const i = lista.findIndex((x) => x.id === id), j = i + (dir < 0 ? -1 : 1);
    if (i < 0) throw new NotFoundException();
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    this.db.tx(() => lista.forEach((x, k) => this.db.run(`UPDATE ${tabela} SET ordem = ? WHERE id = ?`, k + 1, x.id)));
  }

  @Post('aulas/:id/progresso')
  progresso(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    const a = this.db.get<any>('SELECT a.*, t.bloqueada FROM academia_aulas a JOIN academia_trilhas t ON t.id = a.trilha_id WHERE a.id = ?', Number(id));
    if (!a) throw new NotFoundException('Aula não encontrada.');
    if (a.bloqueada) throw new BadRequestException('Este conteúdo não faz parte do seu plano.');
    const seg = Math.max(0, Math.min(a.duracao_seg, Math.round(Number(b?.segundos) || 0)));
    const conc = b?.concluida ? 1 : 0;
    this.db.run(`INSERT INTO academia_progresso (pessoa, aula_id, segundos, concluida, atualizado_em) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(pessoa, aula_id) DO UPDATE SET segundos = MAX(segundos, excluded.segundos), concluida = MAX(concluida, excluded.concluida), atualizado_em = excluded.atualizado_em`,
      this.pessoa(req), a.id, seg, conc, agoraLocal());
    return { ok: true };
  }

  @Post('trilhas/:id/avaliar')
  avaliar(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    const t = this.cartoes(req, 't.id = ? AND t.publicada = 1', Number(id))[0];
    if (!t) throw new NotFoundException();
    if (t.status !== 'concluida') throw new BadRequestException('Conclua a trilha para avaliar.');
    const nota = Number(b?.nota);
    if (!(nota >= 1 && nota <= 5)) throw new BadRequestException('Escolha de 1 a 5 estrelas.');
    const uid = req.user?.id ?? 0;
    this.db.run('DELETE FROM academia_avaliacoes WHERE trilha_id = ? AND usuario_id = ?', t.id, uid);
    this.db.run('INSERT INTO academia_avaliacoes (trilha_id, usuario_id, nota, comentario, criado_em) VALUES (?, ?, ?, ?, ?)',
      t.id, uid, Math.round(nota), String(b?.comentario || '').trim() || null, agoraLocal());
    return { ok: true };
  }

  // ───────────── Ao vivo ─────────────

  @Get('eventos')
  eventos(@Req() req: any) {
    const agora = agoraLocal().replace(' ', 'T').slice(0, 16);
    const todos = this.db.all<any>('SELECT e.*, EXISTS (SELECT 1 FROM academia_inscricoes i WHERE i.evento_id = e.id AND i.usuario_id = ?) inscrito FROM academia_eventos e ORDER BY inicio', req.user.id).map((e) => ({ ...e, inscrito: !!e.inscrito }));
    const proximos = todos.filter((e) => e.inicio.replace(' ', 'T') >= agora);
    return { destaque: proximos[0] || null, proximos: proximos.filter((e) => e.inscrito), anteriores: todos.filter((e) => e.inicio.replace(' ', 'T') < agora).reverse(),
      agenda: proximos };
  }

  @Post('eventos/:id/inscrever')
  inscrever(@Param('id') id: string, @Req() req: any) {
    const e = this.db.get<any>('SELECT id FROM academia_eventos WHERE id = ?', Number(id));
    if (!e) throw new NotFoundException();
    const r = this.db.run('DELETE FROM academia_inscricoes WHERE usuario_id = ? AND evento_id = ?', req.user.id, e.id);
    if (!r.changes) this.db.run('INSERT INTO academia_inscricoes (usuario_id, evento_id) VALUES (?, ?)', req.user.id, e.id);
    return { inscrito: !r.changes };
  }

  // ───────────── Equipe e curadoria ─────────────

  private ligado() {
    return this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'academia_equipe'")?.valor === '1';
  }

  @Get('equipe')
  equipe(@Query('dias') dias = '30') {
    const n = [7, 30, 90].includes(Number(dias)) ? Number(dias) : 30;
    const desde = `${ymd(addDays(new Date(), -n))} 00:00:00`;
    const profs = this.db.all<any>('SELECT id, nome FROM profissionais WHERE ativo = 1 ORDER BY nome');
    const linhas = profs.map((p) => {
      const g = this.db.all<any>(`SELECT g.*, a.duracao_seg, a.trilha_id FROM academia_progresso g JOIN academia_aulas a ON a.id = g.aula_id
        WHERE g.pessoa = ? AND g.atualizado_em >= ?`, `p:${p.id}`, desde);
      const seg = g.reduce((s, x) => s + (x.concluida ? x.duracao_seg : x.segundos), 0);
      const aulas = g.filter((x) => x.concluida).length;
      const porTrilha = this.db.all<any>(`SELECT a.trilha_id, COUNT(*) total, SUM(CASE WHEN g.concluida = 1 THEN 1 ELSE 0 END) feitas FROM academia_aulas a
        LEFT JOIN academia_progresso g ON g.aula_id = a.id AND g.pessoa = ? GROUP BY a.trilha_id`, `p:${p.id}`);
      const ultima = g.sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em))[0]?.atualizado_em || null;
      return { id: p.id, nome: p.nome, minutos: Math.round(seg / 60), aulas, trilhas: porTrilha.filter((t) => t.total && t.feitas >= t.total).length, ultima, ativo: g.length > 0 };
    });
    return { dias: n, ligado: this.ligado(), total: profs.length, estudando: linhas.filter((l) => l.ativo).length,
      minutos: linhas.reduce((s, l) => s + l.minutos, 0), aulas: linhas.reduce((s, l) => s + l.aulas, 0),
      trilhas: linhas.reduce((s, l) => s + l.trilhas, 0), profissionais: linhas };
  }

  @Get('curadoria')
  curadoria(@Req() req: any) {
    const lib = this.db.all<any>('SELECT tipo, ref FROM academia_curadoria');
    const tem = (tipo: string, ref: any) => lib.some((l) => l.tipo === tipo && l.ref === String(ref));
    const cartoes = this.cartoes(req);
    const cats = this.categorias(cartoes);
    const aulas = this.db.all<any>('SELECT a.id, a.titulo, a.ordem, a.trilha_id, t.titulo trilha, t.categoria, t.bloqueada FROM academia_aulas a JOIN academia_trilhas t ON t.id = a.trilha_id WHERE t.publicada = 1 ORDER BY t.ordem, a.ordem');
    // Liberado de verdade: pela categoria, pela trilha ou pela própria aula
    const trilhaLib = (t: any) => tem('categoria', t.categoria) || tem('trilha', t.id);
    return {
      ligado: this.ligado(), itens: lib.length,
      categorias: cats.map((c: any) => ({ nome: c.nome, trilhas: c.trilhas, aulas: c.aulas, bloqueada: !c.tudo_liberado, liberado: tem('categoria', c.nome) })),
      trilhas: cartoes.map((t) => ({ id: t.id, nome: t.titulo, categoria: t.categoria, aulas: t.aulas, bloqueada: t.bloqueada, liberado: trilhaLib(t),
        pela_categoria: tem('categoria', t.categoria) })),
      aulas: aulas.map((a) => ({ id: a.id, nome: a.titulo, trilha: a.trilha, categoria: a.categoria, bloqueada: !!a.bloqueada,
        liberado: trilhaLib({ id: a.trilha_id, categoria: a.categoria }) || tem('aula', a.id), pela_trilha: trilhaLib({ id: a.trilha_id, categoria: a.categoria }) })),
    };
  }

  @Put('curadoria/ligado')
  ligar(@Body() b: any) {
    this.db.run(`INSERT INTO configuracoes (chave, valor) VALUES ('academia_equipe', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor`, b?.ligado ? '1' : '0');
    return { ligado: !!b?.ligado };
  }

  @Put('curadoria')
  liberar(@Body() b: any) {
    if (!['categoria', 'trilha', 'aula'].includes(b?.tipo) || b?.ref === undefined) throw new BadRequestException('Item inválido.');
    const ref = String(b.ref);
    const bloqueada = b.tipo === 'categoria'
      ? this.db.get('SELECT 1 FROM academia_trilhas WHERE categoria = ? AND bloqueada = 1', ref)
      : b.tipo === 'trilha' ? this.db.get('SELECT 1 FROM academia_trilhas WHERE id = ? AND bloqueada = 1', Number(ref))
        : this.db.get('SELECT 1 FROM academia_aulas a JOIN academia_trilhas t ON t.id = a.trilha_id WHERE a.id = ? AND t.bloqueada = 1', Number(ref));
    if (b.liberado && bloqueada) throw new BadRequestException('Conteúdo fora do plano da barbearia não pode ser liberado.');
    this.db.run('DELETE FROM academia_curadoria WHERE tipo = ? AND ref = ?', b.tipo, ref);
    if (b.liberado) this.db.run('INSERT INTO academia_curadoria (tipo, ref) VALUES (?, ?)', b.tipo, ref);
    return { ok: true };
  }
}

const PASTA = path.join(path.dirname(DB_FILE), 'academia');
const MAX = 2 * 1024 ** 3;
const EXTS: Record<string, string> = { '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.m4v': 'video/mp4',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf' };

/** Aceita https:// ou um arquivo enviado para a Academia. */
function link(v: any, oque: string) {
  const url = String(v || '').trim();
  if (!url) return null;
  if (/^https:\/\/\S+$/.test(url) || /^\/api\/academia\/arquivos\/[0-9a-f-]{36}\.[a-z0-9]{2,4}$/.test(url)) return url;
  throw new BadRequestException(`O link do ${oque} precisa começar com https:// ou ser um arquivo enviado.`);
}

/** Apaga do disco os arquivos enviados que deixaram de ser usados. */
function apagar(urls: (string | null | undefined)[]) {
  for (const u of urls) {
    const m = u?.match(/^\/api\/academia\/arquivos\/([0-9a-f-]{36}\.[a-z0-9]{2,4})$/);
    if (m) fs.rmSync(path.join(PASTA, m[1]), { force: true });
  }
}
