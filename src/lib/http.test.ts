import { NextResponse } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@/src/core/auth';
import { lerJsonBody, respostaErro, withApiHandler } from './http';

describe('lib/http', () => {
  describe('lerJsonBody', () => {
    it('faz parse de JSON válido', async () => {
      const request = new Request('http://localhost/api/v1/teste', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nome: 'Turma A', ativo: true }),
      });

      const body = await lerJsonBody(request);
      expect(body).toEqual({ nome: 'Turma A', ativo: true });
    });

    it('lança ValidationError para JSON malformado', async () => {
      const request = new Request('http://localhost/api/v1/teste', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{ "nome": ',
      });

      await expect(lerJsonBody(request)).rejects.toThrow(ValidationError);
    });

    it('lança ValidationError para corpo vazio', async () => {
      const request = new Request('http://localhost/api/v1/teste', {
        method: 'POST',
      });

      await expect(lerJsonBody(request)).rejects.toThrow(ValidationError);
    });
  });

  describe('withApiHandler e respostaErro', () => {
    it('retorna a resposta normal no caminho feliz', async () => {
      const handler = withApiHandler(async () =>
        NextResponse.json({ data: { ok: true } }, { status: 201 })
      );

      const response = await handler(new Request('http://localhost/api/v1/teste'), undefined);

      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({ data: { ok: true } });
    });

    it('traduz DomainError para o status HTTP e payload padronizados', async () => {
      const casos = [
        {
          erro: new UnauthorizedError('Sessão expirada.'),
          statusEsperado: 401,
          codeEsperado: 'UNAUTHORIZED',
          messageEsperada: 'Sessão expirada.',
        },
        {
          erro: new ForbiddenError('Acesso negado à turma.'),
          statusEsperado: 403,
          codeEsperado: 'FORBIDDEN',
          messageEsperada: 'Acesso negado à turma.',
        },
        {
          erro: new NotFoundError('Atividade não encontrada.'),
          statusEsperado: 404,
          codeEsperado: 'NOT_FOUND',
          messageEsperada: 'Atividade não encontrada.',
        },
        {
          erro: new ConflictError('E-mail já cadastrado.'),
          statusEsperado: 409,
          codeEsperado: 'CONFLICT',
          messageEsperada: 'E-mail já cadastrado.',
        },
        {
          erro: new ValidationError('Campo obrigatório ausente.'),
          statusEsperado: 400,
          codeEsperado: 'VALIDATION_ERROR',
          messageEsperada: 'Campo obrigatório ausente.',
        },
      ];

      for (const caso of casos) {
        const handler = withApiHandler(async () => {
          throw caso.erro;
        });

        const response = await handler(new Request('http://localhost/api/v1/teste'), undefined);

        expect(response.status).toBe(caso.statusEsperado);
        expect(await response.json()).toEqual({
          error: {
            code: caso.codeEsperado,
            message: caso.messageEsperada,
          },
        });
      }
    });

    it('mascara erros inesperados como 500 sem vazar detalhes internos', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const erroInterno = new Error('detalhe interno sensivel: senha=123');

      const handler = withApiHandler(async () => {
        throw erroInterno;
      });

      const response = await handler(new Request('http://localhost/api/v1/teste'), undefined);
      const body = await response.json();

      expect(response.status).toBe(500);
      expect(body).toEqual({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Erro interno inesperado.',
        },
      });
      expect(JSON.stringify(body)).not.toContain('detalhe interno sensivel');
      expect(consoleErrorSpy).toHaveBeenCalledWith('[api:unhandled_error]', erroInterno);
    });

    it('respostaErro retorna 500 para valores não-Error lançados', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const response = respostaErro('falha inesperada em string');

      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Erro interno inesperado.',
        },
      });
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    });
  });
});
