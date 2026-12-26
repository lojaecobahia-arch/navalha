import { Body, Controller, ForbiddenException, Get, Headers, HttpCode, Post, Query, Req } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { Public } from './auth';
import { Db } from './db';
import { Atendente } from './atendente';
import { EventsGateway } from './events.gateway';
import { liberados } from './plataforma.controller';

/**
 * Webhook do WhatsApp Cloud API (Meta). A Meta chama este endereço a cada mensagem recebida;
 * o atendente responde e a resposta volta pela API oficial. Responder dentro de 24h da mensagem
 * do cliente é conversa de atendimento, sem cobrança da Meta.
 */
@Controller('whatsapp')
export class WhatsappController {
  private atendente: Atendente;
  constructor(private db: Db, ev: EventsGateway) {
    this.atendente = new Atendente(db, (data, novo) => ev.emit('agenda:alterada', { data, novo }));
  }

  private meta() {
    const r = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'meta_conexao'");
    return r ? JSON.parse(r.valor) : {};
  }

  /** Verificação que a Meta faz quando você cadastra o webhook. */
  @Public()
  @Get(['webhook', 'webhook/:empresa'])
  verificar(@Query('hub.mode') modo: string, @Query('hub.verify_token') token: string, @Query('hub.challenge') desafio: string) {
    const m = this.meta();
    if (modo === 'subscribe' && m.verify_token && token === m.verify_token) return desafio;
    throw new ForbiddenException('Token de verificação não confere.');
  }

  @Public()
  @Post(['webhook', 'webhook/:empresa'])
  @HttpCode(200)
  async receber(@Req() req: any, @Body() body: any, @Headers('x-hub-signature-256') assinatura?: string) {
    const m = this.meta();
    if (m.app_secret) {
      const bruto: Buffer | undefined = req.rawBody;
      const esperado = 'sha256=' + createHmac('sha256', m.app_secret).update(bruto || Buffer.from(JSON.stringify(body))).digest('hex');
      const a = Buffer.from(String(assinatura || '')), b = Buffer.from(esperado);
      if (a.length !== b.length || !timingSafeEqual(a, b)) throw new ForbiddenException('Assinatura inválida.');
    }
    const cfg = this.atendente.config();
    const addon = liberados(this.db, this.db.empresaId).addons.find((x: any) => x.chave === 'ia');
    if (!cfg.ligada || !addon?.ativo || !m.token || !m.phone_id) return { ok: true, ignorado: true };

    for (const entrada of body?.entry || []) {
      for (const mudanca of entrada?.changes || []) {
        const v = mudanca?.value || {};
        const contatos = v.contacts || [];
        for (const msg of v.messages || []) {
          const texto = msg.type === 'text' ? msg.text?.body
            : msg.type === 'interactive' ? (msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title)
            : msg.type === 'button' ? msg.button?.text : null;
          if (!msg.id || !msg.from) continue;
          if (this.db.get('SELECT 1 FROM ia_conversas WHERE msg_id = ?', msg.id)) continue; // a Meta reenvia: não responde duas vezes
          const nome = contatos.find((c: any) => c.wa_id === msg.from)?.profile?.name;
          const r = texto
            ? await this.atendente.responder(msg.from, String(texto).slice(0, 1000), 'whatsapp', nome)
            : { resposta: 'Por aqui eu só consigo ler texto. Me escreve o dia e o horário que você quer? 🙂' };
          this.db.run('UPDATE ia_conversas SET msg_id = ? WHERE id = (SELECT MAX(id) FROM ia_conversas WHERE telefone = ?)', msg.id, msg.from);
          await this.enviar(m, msg.from, r.resposta).catch(() => undefined);
        }
      }
    }
    return { ok: true };
  }

  private async enviar(m: any, para: string, texto: string) {
    await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(m.phone_id)}/messages`, {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${m.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: para, type: 'text', text: { body: texto } }),
    });
  }
}
