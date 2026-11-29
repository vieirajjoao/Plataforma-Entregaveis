import { describe, expect, it, vi } from 'vitest';
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type SessionActor,
} from '@/src/core/auth';
import type { turmaDocentes, turmas } from '@/src/core/db/schemas';

vi.mock('./repository', () => ({
  buscarDocenteAtivoPorId: vi.fn(),
  buscarTurmaPorId: vi.fn(),
  inserirTurma: vi.fn(),
  listarTodasTurmasAtivas: vi.fn(),
  listarTurmasDoProfessor: vi.fn(),
  upsertVinculoDocente: vi.fn(),
}));

vi.mock('@/src/modules/auditoria/service', () => ({
  registrarAuditoria: vi.fn(),
}));

import { registrarAuditoria } from '@/src/modules/auditoria/service';
import {
  buscarDocenteAtivoPorId,
  buscarTurmaPorId,
  inserirTurma,
  listarTodasTurmasAtivas,
  listarTurmasDoProfessor,
  upsertVinculoDocente,
} from './repository';
import { criarTurma, listarTurmasVisiveis, vincularDocenteATurma } from './service';

type TurmaRow = typeof turmas.$inferSelect;
type TurmaDocenteRow = typeof turmaDocentes.$inferSelect;

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const PROF_A_ID = '22222222-2222-4222-8222-222222222222';
const PROF_B_ID = '33333333-3333-4333-8333-333333333333';
const ALUNO_ID = '44444444-4444-4444-8444-444444444444';
const TURMA_ID = '55555555-5555-4555-8555-555555555555';
const VINCULO_ID = '66666666-6666-4666-8666-666666666666';

function criarAtor(overrides: Partial<SessionActor> = {}): SessionActor {
  return {
    id: PROF_A_ID,
    authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    nome: 'Docente',
    role: 'professor',
    ativo: true,
    precisaTrocarSenha: false,
    ...overrides,
  };
}

function criarTurmaMock(overrides: Partial<TurmaRow> = {}): TurmaRow {
  const agora = new Date();
  return {
    id: TURMA_ID,
    nome: '2º Ano B',
    sala: 'Lab 2',
    periodoLetivo: '2026.2',
    professorResponsavelId: PROF_A_ID,
    ativa: true,
    createdAt: agora,
    updatedAt: agora,
    deletedAt: null,
    ...overrides,
  };
}

function criarVinculoMock(overrides: Partial<TurmaDocenteRow> = {}): TurmaDocenteRow {
  return {
    id: VINCULO_ID,
    turmaId: TURMA_ID,
    professorId: PROF_B_ID,
    vinculo: 'substituto',
    ativo: true,
    validoAte: null,
    concedidoPorId: ADMIN_ID,
    createdAt: new Date(),
    ...overrides,
  };
}

describe('modules/turmas/service', () => {
  describe('listarTurmasVisiveis', () => {
    it('lista todas as turmas ativas para admin', async () => {
      const turmasMock = [criarTurmaMock()];
      vi.mocked(listarTodasTurmasAtivas).mockResolvedValue(turmasMock);

      const resultado = await listarTurmasVisiveis(criarAtor({ id: ADMIN_ID, role: 'admin' }));

      expect(resultado).toEqual(turmasMock);
      expect(listarTodasTurmasAtivas).toHaveBeenCalledOnce();
      expect(listarTurmasDoProfessor).not.toHaveBeenCalled();
    });

    it('lista apenas turmas do professor para docente comum', async () => {
      const turmasMock = [criarTurmaMock()];
      vi.mocked(listarTurmasDoProfessor).mockResolvedValue(turmasMock);

      const resultado = await listarTurmasVisiveis(criarAtor({ id: PROF_A_ID, role: 'professor' }));

      expect(resultado).toEqual(turmasMock);
      expect(listarTurmasDoProfessor).toHaveBeenCalledWith(PROF_A_ID);
    });

    it('bloqueia aluno com ForbiddenError', async () => {
      await expect(
        listarTurmasVisiveis(criarAtor({ id: ALUNO_ID, role: 'aluno' }))
      ).rejects.toThrow(ForbiddenError);
    });
  });

  describe('criarTurma', () => {
    it('bloqueia professor comum ao tentar atribuir professorResponsavelId de outro docente', async () => {
      const professor = criarAtor({ id: PROF_A_ID, role: 'professor' });

      await expect(
        criarTurma(professor, {
          nome: 'Turma Nova',
          sala: 'Sala 10',
          periodoLetivo: '2026.2',
          professorResponsavelId: PROF_B_ID,
        })
      ).rejects.toThrow(ForbiddenError);

      expect(inserirTurma).not.toHaveBeenCalled();
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });

    it('permite professor comum criar turma sob sua própria titularidade e grava auditoria', async () => {
      const professor = criarAtor({ id: PROF_A_ID, role: 'professor' });
      const turmaCriada = criarTurmaMock({ professorResponsavelId: PROF_A_ID });
      vi.mocked(inserirTurma).mockResolvedValue(turmaCriada);

      const resultado = await criarTurma(professor, {
        nome: '2º Ano B',
        sala: 'Lab 2',
        periodoLetivo: '2026.2',
      });

      expect(resultado).toEqual(turmaCriada);
      expect(inserirTurma).toHaveBeenCalledWith({
        nome: '2º Ano B',
        sala: 'Lab 2',
        periodoLetivo: '2026.2',
        professorResponsavelId: PROF_A_ID,
      });
      expect(registrarAuditoria).toHaveBeenCalledWith(
        expect.objectContaining({
          atorId: PROF_A_ID,
          acao: 'turma.criar',
          entidade: 'turmas',
          entidadeId: TURMA_ID,
        })
      );
    });

    it('permite admin atribuir turma a docente ativo e grava auditoria', async () => {
      const admin = criarAtor({ id: ADMIN_ID, role: 'admin' });
      const turmaCriada = criarTurmaMock({ professorResponsavelId: PROF_B_ID });

      vi.mocked(buscarDocenteAtivoPorId).mockResolvedValue({
        id: PROF_B_ID,
        role: 'professor',
        ativo: true,
      });
      vi.mocked(inserirTurma).mockResolvedValue(turmaCriada);

      const resultado = await criarTurma(admin, {
        nome: '2º Ano B',
        sala: 'Lab 2',
        periodoLetivo: '2026.2',
        professorResponsavelId: PROF_B_ID,
      });

      expect(resultado).toEqual(turmaCriada);
      expect(buscarDocenteAtivoPorId).toHaveBeenCalledWith(PROF_B_ID);
      expect(inserirTurma).toHaveBeenCalledWith(
        expect.objectContaining({ professorResponsavelId: PROF_B_ID })
      );
      expect(registrarAuditoria).toHaveBeenCalledWith({
        atorId: ADMIN_ID,
        acao: 'turma.criar',
        entidade: 'turmas',
        entidadeId: TURMA_ID,
        metadados: {
          nome: turmaCriada.nome,
          periodoLetivo: turmaCriada.periodoLetivo,
          responsavelId: PROF_B_ID,
        },
      });
    });

    it('rejeita atribuição de admin quando professorResponsavelId é aluno ou inativo', async () => {
      const admin = criarAtor({ id: ADMIN_ID, role: 'admin' });
      vi.mocked(buscarDocenteAtivoPorId).mockResolvedValue({
        id: ALUNO_ID,
        role: 'aluno',
        ativo: true,
      });

      await expect(
        criarTurma(admin, {
          nome: '2º Ano B',
          sala: 'Lab 2',
          periodoLetivo: '2026.2',
          professorResponsavelId: ALUNO_ID,
        })
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('vincularDocenteATurma', () => {
    it('permite apenas admin (bloqueia professor e aluno com ForbiddenError)', async () => {
      const payload = { turmaId: TURMA_ID, professorId: PROF_B_ID, vinculo: 'substituto' };

      await expect(
        vincularDocenteATurma(criarAtor({ id: PROF_A_ID, role: 'professor' }), payload)
      ).rejects.toThrow(ForbiddenError);
      await expect(
        vincularDocenteATurma(criarAtor({ id: ALUNO_ID, role: 'aluno' }), payload)
      ).rejects.toThrow(ForbiddenError);
    });

    it('bloqueia vincular quem já é o professor responsável pela turma com ValidationError', async () => {
      const admin = criarAtor({ id: ADMIN_ID, role: 'admin' });
      vi.mocked(buscarTurmaPorId).mockResolvedValue(
        criarTurmaMock({ professorResponsavelId: PROF_A_ID })
      );

      await expect(
        vincularDocenteATurma(admin, {
          turmaId: TURMA_ID,
          professorId: PROF_A_ID,
          vinculo: 'substituto',
        })
      ).rejects.toThrow(ValidationError);

      expect(upsertVinculoDocente).not.toHaveBeenCalled();
    });

    it('rejeita aluno como docente substituto/auxiliar com NotFoundError', async () => {
      const admin = criarAtor({ id: ADMIN_ID, role: 'admin' });
      vi.mocked(buscarTurmaPorId).mockResolvedValue(
        criarTurmaMock({ professorResponsavelId: PROF_A_ID })
      );
      vi.mocked(buscarDocenteAtivoPorId).mockResolvedValue({
        id: ALUNO_ID,
        role: 'aluno',
        ativo: true,
      });

      await expect(
        vincularDocenteATurma(admin, {
          turmaId: TURMA_ID,
          professorId: ALUNO_ID,
          vinculo: 'auxiliar',
        })
      ).rejects.toThrow(NotFoundError);

      expect(upsertVinculoDocente).not.toHaveBeenCalled();
    });

    it('vincula docente ativo com sucesso e grava auditoria', async () => {
      const admin = criarAtor({ id: ADMIN_ID, role: 'admin' });
      const validoAte = new Date('2026-12-31T23:59:59.000Z');
      const registroMock = criarVinculoMock({ validoAte });

      vi.mocked(buscarTurmaPorId).mockResolvedValue(
        criarTurmaMock({ professorResponsavelId: PROF_A_ID })
      );
      vi.mocked(buscarDocenteAtivoPorId).mockResolvedValue({
        id: PROF_B_ID,
        role: 'professor',
        ativo: true,
      });
      vi.mocked(upsertVinculoDocente).mockResolvedValue(registroMock);

      const resultado = await vincularDocenteATurma(admin, {
        turmaId: TURMA_ID,
        professorId: PROF_B_ID,
        vinculo: 'substituto',
        validoAte,
      });

      expect(resultado).toEqual(registroMock);
      expect(upsertVinculoDocente).toHaveBeenCalledWith({
        turmaId: TURMA_ID,
        professorId: PROF_B_ID,
        vinculo: 'substituto',
        validoAte,
        concedidoPorId: ADMIN_ID,
      });
      expect(registrarAuditoria).toHaveBeenCalledWith({
        atorId: ADMIN_ID,
        acao: 'turma.vincular_docente',
        entidade: 'turma_docentes',
        entidadeId: VINCULO_ID,
        metadados: {
          turmaId: TURMA_ID,
          professorId: PROF_B_ID,
          vinculo: 'substituto',
          validoAte,
        },
      });
    });
  });
});
