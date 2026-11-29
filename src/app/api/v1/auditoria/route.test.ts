import { describe, expect, it, vi } from 'vitest';
import type { SessionActor } from '@/src/core/auth';

vi.mock('@/src/lib/session', () => ({
  obterSessionActor: vi.fn(),
}));

vi.mock('@/src/modules/auditoria/service', () => ({
  listarLogsAuditoria: vi.fn(),
}));

import { obterSessionActor } from '@/src/lib/session';
import { listarLogsAuditoria } from '@/src/modules/auditoria/service';
import { GET } from './route';

type AuditLogItem = Awaited<ReturnType<typeof listarLogsAuditoria>>[number];

const ADMIN_ACTOR: SessionActor = {
  id: '11111111-1111-4111-8111-111111111111',
  authUserId: '22222222-2222-4222-8222-222222222222',
  nome: 'Admin',
  role: 'admin',
  ativo: true,
  precisaTrocarSenha: false,
};

function criarLogMock(): AuditLogItem {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    acao: 'turma.criar',
    entidade: 'turmas',
    entidadeId: '44444444-4444-4444-8444-444444444444',
    metadados: { nome: '3º Ano A' },
    createdAt: new Date('2026-10-01T12:00:00.000Z'),
    atorId: ADMIN_ACTOR.id,
    atorNome: ADMIN_ACTOR.nome,
    atorRole: ADMIN_ACTOR.role,
  };
}

describe('GET /api/v1/auditoria', () => {
  it('chama listarLogsAuditoria apenas com actor quando limite está ausente', async () => {
    const log = criarLogMock();
    vi.mocked(obterSessionActor).mockResolvedValue(ADMIN_ACTOR);
    vi.mocked(listarLogsAuditoria).mockResolvedValue([log]);

    const response = await GET(new Request('http://localhost/api/v1/auditoria'), undefined);

    expect(response.status).toBe(200);
    expect(listarLogsAuditoria).toHaveBeenCalledWith(ADMIN_ACTOR);
    expect(vi.mocked(listarLogsAuditoria).mock.calls[0]?.length).toBe(1);
    expect(await response.json()).toEqual({
      data: [{ ...log, createdAt: log.createdAt.toISOString() }],
    });
  });

  it('repassa limite inteiro positivo válido quando informado na query string', async () => {
    const log = criarLogMock();
    vi.mocked(obterSessionActor).mockResolvedValue(ADMIN_ACTOR);
    vi.mocked(listarLogsAuditoria).mockResolvedValue([log]);

    const response = await GET(
      new Request('http://localhost/api/v1/auditoria?limite=25'),
      undefined
    );

    expect(response.status).toBe(200);
    expect(listarLogsAuditoria).toHaveBeenCalledWith(ADMIN_ACTOR, 25);
    expect(await response.json()).toEqual({
      data: [{ ...log, createdAt: log.createdAt.toISOString() }],
    });
  });

  it('retorna 400 (ValidationError) quando limite é inválido', async () => {
    vi.mocked(obterSessionActor).mockResolvedValue(ADMIN_ACTOR);

    for (const limiteInvalido of ['abc', '0', '-5', '12.5', '']) {
      vi.mocked(listarLogsAuditoria).mockClear();

      const response = await GET(
        new Request(`http://localhost/api/v1/auditoria?limite=${limiteInvalido}`),
        undefined
      );

      expect(response.status).toBe(400);
      expect(listarLogsAuditoria).not.toHaveBeenCalled();
      expect(await response.json()).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'O parâmetro limite deve ser um número inteiro positivo.',
        },
      });
    }
  });
});
