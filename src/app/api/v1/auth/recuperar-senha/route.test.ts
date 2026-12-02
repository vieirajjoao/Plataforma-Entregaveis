import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/src/modules/usuarios/service', () => ({
  solicitarRecuperacaoSenha: vi.fn(),
}));

import { solicitarRecuperacaoSenha } from '@/src/modules/usuarios/service';
import { POST } from './route';

const MENSAGEM_GENERICA =
  'Se o e-mail estiver cadastrado e ativo, enviaremos as instruções de recuperação.';

describe('POST /api/v1/auth/recuperar-senha', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('usa NEXT_PUBLIC_APP_URL quando definida e retorna 200', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '  https://entregaveis.escola.edu.br  ');
    vi.mocked(solicitarRecuperacaoSenha).mockResolvedValue({ message: MENSAGEM_GENERICA });

    const request = new Request('http://localhost:3000/api/v1/auth/recuperar-senha', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'prof@escola.edu.br' }),
    });

    const response = await POST(request, undefined);

    expect(response.status).toBe(200);
    expect(solicitarRecuperacaoSenha).toHaveBeenCalledWith(
      { email: 'prof@escola.edu.br' },
      'https://entregaveis.escola.edu.br'
    );
    expect(await response.json()).toEqual({ data: { message: MENSAGEM_GENERICA } });
  });

  it('em produção sem NEXT_PUBLIC_APP_URL retorna 500 (APP_CONFIG_ERROR) sem confiar no header Host', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');

    const request = new Request('https://evil.example.com/api/v1/auth/recuperar-senha', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        host: 'evil.example.com',
      },
      body: JSON.stringify({ email: 'prof@escola.edu.br' }),
    });

    const response = await POST(request, undefined);

    expect(response.status).toBe(500);
    expect(solicitarRecuperacaoSenha).not.toHaveBeenCalled();
    expect(await response.json()).toEqual({
      error: {
        code: 'APP_CONFIG_ERROR',
        message: 'NEXT_PUBLIC_APP_URL não configurada em produção.',
      },
    });
  });

  it('em ambiente não-produção sem NEXT_PUBLIC_APP_URL usa origin da request como fallback', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.mocked(solicitarRecuperacaoSenha).mockResolvedValue({ message: MENSAGEM_GENERICA });

    const request = new Request('http://localhost:3000/api/v1/auth/recuperar-senha', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'prof@escola.edu.br' }),
    });

    const response = await POST(request, undefined);

    expect(response.status).toBe(200);
    expect(solicitarRecuperacaoSenha).toHaveBeenCalledWith(
      { email: 'prof@escola.edu.br' },
      'http://localhost:3000'
    );
    expect(await response.json()).toEqual({ data: { message: MENSAGEM_GENERICA } });
  });
});
