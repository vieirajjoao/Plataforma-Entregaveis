import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DomainError } from '@/src/core/auth';
import { enviarEmail } from './provider';
import type { EmailMensagem } from './types';

function criarMensagemTeste(overrides: Partial<EmailMensagem> = {}): EmailMensagem {
  return {
    to: 'docente@escola.exemplo',
    subject: 'Redefinição de senha — Plataforma de Entregáveis',
    html: '<p>Clique em <a href="https://escola.exemplo/reset?token=SEGREDO_TOKEN_999">redefinir</a></p>',
    text: 'Acesse https://escola.exemplo/reset?token=SEGREDO_TOKEN_999 para redefinir sua senha.',
    ...overrides,
  };
}

describe('core/email/provider', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('RESEND_API_KEY', undefined);
    vi.stubEnv('EMAIL_FROM', undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe('fallback em desenvolvimento', () => {
    it('retorna { id: "dev-console", provider: "console" } sem chamar fetch e sem vazar html/text nos logs', async () => {
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMock);
      const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

      const mensagem = criarMensagemTeste();
      const resultado = await enviarEmail(mensagem);

      expect(resultado).toEqual({ id: 'dev-console', provider: 'console' });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(infoSpy).toHaveBeenCalledTimes(1);

      const linhaLog = infoSpy.mock.calls.flat().join(' ');
      expect(linhaLog).toContain(mensagem.to);
      expect(linhaLog).toContain(mensagem.subject);
      expect(linhaLog).not.toContain('SEGREDO_TOKEN_999');
      expect(linhaLog).not.toContain(mensagem.html);
      expect(linhaLog).not.toContain(mensagem.text);
    });
  });

  describe('produção sem credenciais', () => {
    it('lança DomainError (EMAIL_CONFIG_ERROR, 500) sem chamar fetch quando RESEND_API_KEY e EMAIL_FROM estão ausentes', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMock);

      const erro = await enviarEmail(criarMensagemTeste()).catch(
        (cause: unknown) => cause
      );

      expect(erro).toBeInstanceOf(DomainError);
      expect(erro).toMatchObject({
        code: 'EMAIL_CONFIG_ERROR',
        statusCode: 500,
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('lança DomainError (EMAIL_CONFIG_ERROR, 500) em produção quando falta apenas EMAIL_FROM', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('RESEND_API_KEY', 're_test_key_123');
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMock);

      const erro = await enviarEmail(criarMensagemTeste()).catch(
        (cause: unknown) => cause
      );

      expect(erro).toBeInstanceOf(DomainError);
      expect(erro).toMatchObject({
        code: 'EMAIL_CONFIG_ERROR',
        statusCode: 500,
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('envio via Resend', () => {
    it('envia requisição POST com headers e payload corretos e retorna o id da resposta', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('RESEND_API_KEY', 're_live_chave_secreta');
      vi.stubEnv('EMAIL_FROM', 'Plataforma <noreply@escola.exemplo>');

      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'email_abc_123' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
      vi.stubGlobal('fetch', fetchMock);

      const mensagem = criarMensagemTeste();
      const resultado = await enviarEmail(mensagem);

      expect(resultado).toEqual({
        id: 'email_abc_123',
        provider: 'resend',
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const chamada = fetchMock.mock.calls[0];
      expect(chamada).toBeDefined();
      if (!chamada) {
        throw new Error('Chamada esperada ao fetch não foi registrada.');
      }

      const [url, init] = chamada;
      expect(url).toBe('https://api.resend.com/emails');
      expect(init?.method).toBe('POST');
      expect(init?.headers).toEqual({
        Authorization: 'Bearer re_live_chave_secreta',
        'Content-Type': 'application/json',
      });
      expect(typeof init?.body).toBe('string');
      expect(JSON.parse(String(init?.body))).toEqual({
        from: 'Plataforma <noreply@escola.exemplo>',
        to: [mensagem.to],
        subject: mensagem.subject,
        html: mensagem.html,
        text: mensagem.text,
      });
    });

    it('usa fallback "resend-sent" quando a resposta do Resend não inclui o campo id', async () => {
      vi.stubEnv('RESEND_API_KEY', 're_test_123');
      vi.stubEnv('EMAIL_FROM', 'noreply@escola.exemplo');

      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
        new Response(JSON.stringify({}), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
      vi.stubGlobal('fetch', fetchMock);

      const resultado = await enviarEmail(criarMensagemTeste());

      expect(resultado).toEqual({
        id: 'resend-sent',
        provider: 'resend',
      });
    });
  });

  describe('falha HTTP do Resend', () => {
    it('lança DomainError (EMAIL_PROVIDER_ERROR, 502) quando o Resend retorna status 422', async () => {
      vi.stubEnv('RESEND_API_KEY', 're_test_123');
      vi.stubEnv('EMAIL_FROM', 'noreply@escola.exemplo');

      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
        new Response('{"message":"Invalid recipient"}', { status: 422 })
      );
      vi.stubGlobal('fetch', fetchMock);

      const erro = await enviarEmail(criarMensagemTeste()).catch(
        (cause: unknown) => cause
      );

      expect(erro).toBeInstanceOf(DomainError);
      expect(erro).toMatchObject({
        code: 'EMAIL_PROVIDER_ERROR',
        statusCode: 502,
      });
      expect((erro as Error).message).toContain('422');
      expect((erro as Error).message).toContain('Invalid recipient');
    });

    it('lança DomainError (EMAIL_PROVIDER_ERROR, 502) quando o Resend retorna status 500', async () => {
      vi.stubEnv('RESEND_API_KEY', 're_test_123');
      vi.stubEnv('EMAIL_FROM', 'noreply@escola.exemplo');

      const respostaErro = new Response('', { status: 500 });
      vi.spyOn(respostaErro, 'text').mockRejectedValueOnce(new Error('Falha ao ler stream'));

      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(respostaErro);
      vi.stubGlobal('fetch', fetchMock);

      const erro = await enviarEmail(criarMensagemTeste()).catch(
        (cause: unknown) => cause
      );

      expect(erro).toBeInstanceOf(DomainError);
      expect(erro).toMatchObject({
        code: 'EMAIL_PROVIDER_ERROR',
        statusCode: 502,
      });
      expect((erro as Error).message).toContain('500');
      expect((erro as Error).message).toContain('erro desconhecido');
    });
  });
});
