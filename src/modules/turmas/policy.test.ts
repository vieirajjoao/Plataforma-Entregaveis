import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, NotFoundError, type SessionActor } from '@/src/core/auth';
import type { turmas } from '@/src/core/db/schemas';

vi.mock('./repository', () => ({
  buscarTurmaPorId: vi.fn(),
  possuiVinculoDocenteAtivo: vi.fn(),
}));

import { exigirAcessoDocenteTurma } from './policy';
import { buscarTurmaPorId, possuiVinculoDocenteAtivo } from './repository';

type TurmaRow = typeof turmas.$inferSelect;

const TURMA_ID = '11111111-1111-4111-8111-111111111111';
const TITULAR_ID = '22222222-2222-4222-8222-222222222222';
const SUBSTITUTO_ID = '33333333-3333-4333-8333-333333333333';
const ADMIN_ID = '44444444-4444-4444-8444-444444444444';
const ALUNO_ID = '55555555-5555-4555-8555-555555555555';

function criarAtor(overrides: Partial<SessionActor> = {}): SessionActor {
  return {
    id: TITULAR_ID,
    authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    nome: 'Usuário Teste',
    role: 'professor',
    ativo: true,
    precisaTrocarSenha: false,
    ...overrides,
  };
}

function criarTurma(overrides: Partial<TurmaRow> = {}): TurmaRow {
  const agora = new Date();
  return {
    id: TURMA_ID,
    nome: '3º Ano A',
    sala: 'Sala 101',
    periodoLetivo: '2026.2',
    professorResponsavelId: TITULAR_ID,
    ativa: true,
    createdAt: agora,
    updatedAt: agora,
    deletedAt: null,
    ...overrides,
  };
}

describe('modules/turmas/policy — exigirAcessoDocenteTurma', () => {
  it('lança NotFoundError quando a turma não existe', async () => {
    vi.mocked(buscarTurmaPorId).mockResolvedValue(null as never);

    await expect(
      exigirAcessoDocenteTurma(criarAtor({ id: ADMIN_ID, role: 'admin' }), TURMA_ID)
    ).rejects.toThrow(NotFoundError);
  });

  it('lança NotFoundError quando a turma possui deletedAt preenchido', async () => {
    vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurma({ deletedAt: new Date() }));

    await expect(
      exigirAcessoDocenteTurma(criarAtor({ id: ADMIN_ID, role: 'admin' }), TURMA_ID)
    ).rejects.toThrow(NotFoundError);
  });

  it('permite acesso para admin sem verificar vínculo docente', async () => {
    const turma = criarTurma();
    vi.mocked(buscarTurmaPorId).mockResolvedValue(turma);

    const resultado = await exigirAcessoDocenteTurma(
      criarAtor({ id: ADMIN_ID, role: 'admin' }),
      TURMA_ID
    );

    expect(resultado).toEqual(turma);
    expect(possuiVinculoDocenteAtivo).not.toHaveBeenCalled();
  });

  it('permite acesso para o professor titular da turma sem consultar substitutos', async () => {
    const turma = criarTurma({ professorResponsavelId: TITULAR_ID });
    vi.mocked(buscarTurmaPorId).mockResolvedValue(turma);

    const resultado = await exigirAcessoDocenteTurma(
      criarAtor({ id: TITULAR_ID, role: 'professor' }),
      TURMA_ID
    );

    expect(resultado).toEqual(turma);
    expect(possuiVinculoDocenteAtivo).not.toHaveBeenCalled();
  });

  it('permite acesso para professor substituto ou auxiliar com vínculo ativo', async () => {
    const turma = criarTurma({ professorResponsavelId: TITULAR_ID });
    vi.mocked(buscarTurmaPorId).mockResolvedValue(turma);
    vi.mocked(possuiVinculoDocenteAtivo).mockResolvedValue(true);

    const resultado = await exigirAcessoDocenteTurma(
      criarAtor({ id: SUBSTITUTO_ID, role: 'professor' }),
      TURMA_ID
    );

    expect(resultado).toEqual(turma);
    expect(possuiVinculoDocenteAtivo).toHaveBeenCalledWith(TURMA_ID, SUBSTITUTO_ID);
  });

  it('bloqueia professor sem vínculo ativo com ForbiddenError', async () => {
    const turma = criarTurma({ professorResponsavelId: TITULAR_ID });
    vi.mocked(buscarTurmaPorId).mockResolvedValue(turma);
    vi.mocked(possuiVinculoDocenteAtivo).mockResolvedValue(false);

    await expect(
      exigirAcessoDocenteTurma(criarAtor({ id: SUBSTITUTO_ID, role: 'professor' }), TURMA_ID)
    ).rejects.toThrow(ForbiddenError);
  });

  it('bloqueia aluno com ForbiddenError', async () => {
    const turma = criarTurma();
    vi.mocked(buscarTurmaPorId).mockResolvedValue(turma);

    await expect(
      exigirAcessoDocenteTurma(criarAtor({ id: ALUNO_ID, role: 'aluno' }), TURMA_ID)
    ).rejects.toThrow(ForbiddenError);
    expect(possuiVinculoDocenteAtivo).not.toHaveBeenCalled();
  });
});
