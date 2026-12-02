import { describe, expect, it, vi } from 'vitest';
import { ValidationError, type SessionActor } from '@/src/core/auth';

vi.mock('@/src/lib/session', () => ({
  obterSessionActor: vi.fn(),
}));

vi.mock('@/src/modules/matriculas/service', () => ({
  alterarStatusMatricula: vi.fn(),
}));

import { obterSessionActor } from '@/src/lib/session';
import { alterarStatusMatricula } from '@/src/modules/matriculas/service';
import { PATCH } from './route';

type MatriculaAtualizada = Awaited<ReturnType<typeof alterarStatusMatricula>>;

const PROFESSOR_ACTOR: SessionActor = {
  id: '11111111-1111-4111-8111-111111111111',
  authUserId: '22222222-2222-4222-8222-222222222222',
  nome: 'Prof. Carlos',
  role: 'professor',
  ativo: true,
  precisaTrocarSenha: false,
};

const TURMA_URL_ID = '33333333-3333-4333-8333-333333333333';
const ALUNO_URL_ID = '44444444-4444-4444-8444-444444444444';
const TURMA_INJETADA_ID = '99999999-9999-4999-8999-999999999999';
const ALUNO_INJETADO_ID = '88888888-8888-4888-8888-888888888888';

function criarMatriculaMock(): MatriculaAtualizada {
  return {
    id: '55555555-5555-4555-8555-555555555555',
    turmaId: TURMA_URL_ID,
    alunoId: ALUNO_URL_ID,
    status: 'trancada',
    matriculadoEm: new Date('2026-08-01T10:00:00.000Z'),
    encerradoEm: new Date('2026-10-01T10:00:00.000Z'),
  };
}

describe('PATCH /api/v1/turmas/[id]/alunos/[alunoId]', () => {
  it('garante que turmaId e alunoId da URL prevalecem sobre IDs enviados no JSON body', async () => {
    const matricula = criarMatriculaMock();
    vi.mocked(obterSessionActor).mockResolvedValue(PROFESSOR_ACTOR);
    vi.mocked(alterarStatusMatricula).mockResolvedValue(matricula);

    const request = new Request(
      `http://localhost/api/v1/turmas/${TURMA_URL_ID}/alunos/${ALUNO_URL_ID}`,
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          turmaId: TURMA_INJETADA_ID,
          alunoId: ALUNO_INJETADO_ID,
          status: 'trancada',
        }),
      }
    );

    const response = await PATCH(request, {
      params: Promise.resolve({ id: TURMA_URL_ID, alunoId: ALUNO_URL_ID }),
    });

    expect(response.status).toBe(200);
    expect(alterarStatusMatricula).toHaveBeenCalledWith(PROFESSOR_ACTOR, {
      turmaId: TURMA_URL_ID,
      alunoId: ALUNO_URL_ID,
      status: 'trancada',
    });
    expect(await response.json()).toEqual({
      data: {
        ...matricula,
        matriculadoEm: matricula.matriculadoEm.toISOString(),
        encerradoEm: matricula.encerradoEm?.toISOString() ?? null,
      },
    });
  });

  it('trata body não-objeto (null, array e primitivos) sem estourar 500', async () => {
    vi.mocked(obterSessionActor).mockResolvedValue(PROFESSOR_ACTOR);
    vi.mocked(alterarStatusMatricula).mockRejectedValue(
      new ValidationError('Dados inválidos.')
    );

    for (const corpo of ['null', '["ativa"]', '"ativa"', '123']) {
      vi.mocked(alterarStatusMatricula).mockClear();

      const request = new Request(
        `http://localhost/api/v1/turmas/${TURMA_URL_ID}/alunos/${ALUNO_URL_ID}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: corpo,
        }
      );

      const response = await PATCH(request, {
        params: Promise.resolve({ id: TURMA_URL_ID, alunoId: ALUNO_URL_ID }),
      });

      expect(response.status).toBe(400);
      expect(alterarStatusMatricula).toHaveBeenCalledWith(PROFESSOR_ACTOR, {
        turmaId: TURMA_URL_ID,
        alunoId: ALUNO_URL_ID,
      });
    }
  });
});
