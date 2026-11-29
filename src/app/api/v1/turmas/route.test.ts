import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, type SessionActor } from '@/src/core/auth';

vi.mock('@/src/lib/session', () => ({
  obterSessionActor: vi.fn(),
}));

vi.mock('@/src/modules/turmas/service', () => ({
  listarTurmasVisiveis: vi.fn(),
  criarTurma: vi.fn(),
}));

import { obterSessionActor } from '@/src/lib/session';
import { criarTurma, listarTurmasVisiveis } from '@/src/modules/turmas/service';
import { GET, POST } from './route';

type TurmaCriada = Awaited<ReturnType<typeof criarTurma>>;

const PROFESSOR_ACTOR: SessionActor = {
  id: '11111111-1111-4111-8111-111111111111',
  authUserId: '22222222-2222-4222-8222-222222222222',
  nome: 'Prof. Maria',
  role: 'professor',
  ativo: true,
  precisaTrocarSenha: false,
};

function criarTurmaMock(): TurmaCriada {
  const agora = new Date('2026-10-01T12:00:00.000Z');
  return {
    id: '33333333-3333-4333-8333-333333333333',
    nome: '3º Ano A',
    sala: 'Sala 12',
    periodoLetivo: '2026.2',
    professorResponsavelId: PROFESSOR_ACTOR.id,
    ativa: true,
    createdAt: agora,
    updatedAt: agora,
    deletedAt: null,
  };
}

describe('/api/v1/turmas', () => {
  it('GET retorna 200 com a lista de turmas visíveis', async () => {
    const turma = criarTurmaMock();
    vi.mocked(obterSessionActor).mockResolvedValue(PROFESSOR_ACTOR);
    vi.mocked(listarTurmasVisiveis).mockResolvedValue([turma]);

    const response = await GET(new Request('http://localhost/api/v1/turmas'), undefined);
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(listarTurmasVisiveis).toHaveBeenCalledWith(PROFESSOR_ACTOR);
    expect(json).toEqual({
      data: [
        {
          ...turma,
          createdAt: turma.createdAt.toISOString(),
          updatedAt: turma.updatedAt.toISOString(),
        },
      ],
    });
  });

  it('POST retorna 201 ao criar turma com JSON válido', async () => {
    const turma = criarTurmaMock();
    const payload = { nome: '3º Ano A', sala: 'Sala 12', periodoLetivo: '2026.2' };

    vi.mocked(obterSessionActor).mockResolvedValue(PROFESSOR_ACTOR);
    vi.mocked(criarTurma).mockResolvedValue(turma);

    const request = new Request('http://localhost/api/v1/turmas', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const response = await POST(request, undefined);

    expect(response.status).toBe(201);
    expect(criarTurma).toHaveBeenCalledWith(PROFESSOR_ACTOR, payload);
    expect(await response.json()).toEqual({
      data: {
        ...turma,
        createdAt: turma.createdAt.toISOString(),
        updatedAt: turma.updatedAt.toISOString(),
      },
    });
  });

  it('POST retorna 400 quando recebe JSON inválido', async () => {
    vi.mocked(obterSessionActor).mockResolvedValue(PROFESSOR_ACTOR);

    const request = new Request('http://localhost/api/v1/turmas', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{json-invalido',
    });

    const response = await POST(request, undefined);

    expect(response.status).toBe(400);
    expect(criarTurma).not.toHaveBeenCalled();
    expect(await response.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Corpo da requisição JSON inválido ou ausente.',
      },
    });
  });

  it('propaga ForbiddenError do serviço como 403', async () => {
    vi.mocked(obterSessionActor).mockResolvedValue({
      ...PROFESSOR_ACTOR,
      role: 'aluno',
    });
    vi.mocked(listarTurmasVisiveis).mockRejectedValue(
      new ForbiddenError('Permissão insuficiente.')
    );

    const response = await GET(new Request('http://localhost/api/v1/turmas'), undefined);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'Permissão insuficiente.',
      },
    });
  });
});
