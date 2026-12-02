import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, apiRequest } from './api-client';

describe('lib/api-client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('GET com sucesso retorna payload.data e envia credentials same-origin sem Content-Type', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ data: { id: 'u-1', nome: 'Ana' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const resultado = await apiRequest<{ id: string; nome: string }>('/api/v1/auth/me');

    expect(resultado).toEqual({ id: 'u-1', nome: 'Ana' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/me', {
      method: 'GET',
      headers: undefined,
      body: undefined,
      credentials: 'same-origin',
      signal: undefined,
    });
  });

  it('POST com body envia header Content-Type application/json e JSON.stringify(body)', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ data: { ok: true } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const payload = { identificador: 'prof@escola.edu.br', senha: 'segredo-super-seguro' };
    const resultado = await apiRequest<{ ok: boolean }>('/api/v1/auth/login', {
      method: 'POST',
      body: payload,
    });

    expect(resultado).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'same-origin',
      signal: undefined,
    });
  });

  it('lança ApiClientError preservando status, code e message em resposta HTTP de erro estruturada', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'UNAUTHORIZED',
            message: 'Credenciais inválidas.',
          },
        }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apiRequest('/api/v1/auth/login', {
        method: 'POST',
        body: { identificador: 'aluno', senha: 'errada' },
      })
    ).rejects.toSatisfy((erro: unknown) => {
      expect(erro).toBeInstanceOf(ApiClientError);
      const apiError = erro as ApiClientError;
      expect(apiError.status).toBe(401);
      expect(apiError.code).toBe('UNAUTHORIZED');
      expect(apiError.message).toBe('Credenciais inválidas.');
      return true;
    });
  });

  it('lança ApiClientError com fallback REQUEST_FAILED em erro HTTP sem JSON válido', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('<html>502 Bad Gateway</html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/api/v1/auth/me')).rejects.toSatisfy((erro: unknown) => {
      expect(erro).toBeInstanceOf(ApiClientError);
      const apiError = erro as ApiClientError;
      expect(apiError.status).toBe(502);
      expect(apiError.code).toBe('REQUEST_FAILED');
      expect(apiError.message).toBe(
        'Não foi possível concluir a solicitação. Tente novamente.'
      );
      return true;
    });
  });

  it('lança ApiClientError com code INVALID_RESPONSE em 200 sem campo data', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/api/v1/auth/me')).rejects.toSatisfy((erro: unknown) => {
      expect(erro).toBeInstanceOf(ApiClientError);
      const apiError = erro as ApiClientError;
      expect(apiError.status).toBe(200);
      expect(apiError.code).toBe('INVALID_RESPONSE');
      expect(apiError.message).toBe('Resposta inesperada do servidor.');
      return true;
    });
  });

  it('lança ApiClientError com code INVALID_RESPONSE em 200 com JSON inválido', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('texto-nao-json', {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/api/v1/auth/me')).rejects.toSatisfy((erro: unknown) => {
      expect(erro).toBeInstanceOf(ApiClientError);
      const apiError = erro as ApiClientError;
      expect(apiError.status).toBe(200);
      expect(apiError.code).toBe('INVALID_RESPONSE');
      expect(apiError.message).toBe('Resposta inesperada do servidor.');
      return true;
    });
  });
});
