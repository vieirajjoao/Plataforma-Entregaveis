import { describe, expect, it, vi } from 'vitest';
import type { SessionActor } from '@/src/core/auth';

vi.mock('@/src/lib/session', () => ({
  obterSessionActor: vi.fn(),
}));

import { obterSessionActor } from '@/src/lib/session';
import { GET } from './route';

function criarAtor(overrides: Partial<SessionActor> = {}): SessionActor {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    authUserId: '22222222-2222-4222-8222-222222222222',
    nome: 'Aluno Teste',
    role: 'aluno',
    ativo: true,
    precisaTrocarSenha: false,
    ...overrides,
  };
}

describe('GET /api/v1/auth/me', () => {
  it('retorna 401 quando não há sessão autenticada', async () => {
    vi.mocked(obterSessionActor).mockResolvedValue(null);

    const response = await GET(new Request('http://localhost/api/v1/auth/me'), undefined);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Autenticação necessária.',
      },
    });
  });

  it('retorna 403 quando a conta está inativa', async () => {
    vi.mocked(obterSessionActor).mockResolvedValue(criarAtor({ ativo: false }));

    const response = await GET(new Request('http://localhost/api/v1/auth/me'), undefined);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'Sua conta está inativa.',
      },
    });
  });

  it('retorna 200 com o ator mesmo quando precisaTrocarSenha é true', async () => {
    const ator = criarAtor({ precisaTrocarSenha: true });
    vi.mocked(obterSessionActor).mockResolvedValue(ator);

    const response = await GET(new Request('http://localhost/api/v1/auth/me'), undefined);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: ator });
  });
});


