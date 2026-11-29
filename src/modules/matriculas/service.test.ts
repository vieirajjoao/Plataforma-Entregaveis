import { describe, expect, it, vi } from 'vitest';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  type SessionActor,
} from '@/src/core/auth';
import type { matriculas, turmas } from '@/src/core/db/schemas';

vi.mock('./repository', () => ({
  atualizarStatusMatricula: vi.fn(),
  buscarAlunoAtivoPorId: vi.fn(),
  listarAlunosDaTurma: vi.fn(),
  listarTurmasAtivasDoAluno: vi.fn(),
  upsertMatriculaAtiva: vi.fn(),
}));

vi.mock('@/src/modules/turmas/repository', () => ({
  buscarTurmaPorId: vi.fn(),
  possuiVinculoDocenteAtivo: vi.fn(),
}));

vi.mock('@/src/modules/auditoria/service', () => ({
  registrarAuditoria: vi.fn(),
}));

import { registrarAuditoria } from '@/src/modules/auditoria/service';
import { buscarTurmaPorId, possuiVinculoDocenteAtivo } from '@/src/modules/turmas/repository';
import {
  atualizarStatusMatricula as atualizarStatusMatriculaDb,
  buscarAlunoAtivoPorId,
  listarAlunosDaTurma,
  listarTurmasAtivasDoAluno,
  upsertMatriculaAtiva,
} from './repository';
import {
  alterarStatusMatricula,
  listarAlunosPorTurma,
  listarMinhasTurmas,
  matricularAluno,
} from './service';

type TurmaRow = typeof turmas.$inferSelect;
type MatriculaRow = typeof matriculas.$inferSelect;

const TURMA_ID = '11111111-1111-4111-8111-111111111111';
const ALUNO_ID = '22222222-2222-4222-8222-222222222222';
const MATRICULA_ID = '33333333-3333-4333-8333-333333333333';
const PROF_TITULAR_ID = '44444444-4444-4444-8444-444444444444';
const PROF_EXTERNO_ID = '55555555-5555-4555-8555-555555555555';
const ADMIN_ID = '66666666-6666-4666-8666-666666666666';

function criarAtor(overrides: Partial<SessionActor> = {}): SessionActor {
  return {
    id: PROF_TITULAR_ID,
    authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    nome: 'Docente Titular',
    role: 'professor',
    ativo: true,
    precisaTrocarSenha: false,
    ...overrides,
  };
}

function criarTurmaRow(overrides: Partial<TurmaRow> = {}): TurmaRow {
  const agora = new Date();
  return {
    id: TURMA_ID,
    nome: '3º Ano A',
    sala: 'Sala 12',
    periodoLetivo: '2026.2',
    professorResponsavelId: PROF_TITULAR_ID,
    ativa: true,
    createdAt: agora,
    updatedAt: agora,
    deletedAt: null,
    ...overrides,
  };
}

function criarMatriculaRow(overrides: Partial<MatriculaRow> = {}): MatriculaRow {
  return {
    id: MATRICULA_ID,
    turmaId: TURMA_ID,
    alunoId: ALUNO_ID,
    status: 'ativa',
    matriculadoEm: new Date(),
    encerradoEm: null,
    ...overrides,
  };
}

describe('modules/matriculas/service', () => {
  describe('matricularAluno', () => {
    it('exige permissão turma:manage_own (bloqueia aluno e não autenticado)', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });

      await expect(
        matricularAluno(aluno, { turmaId: TURMA_ID, alunoId: ALUNO_ID })
      ).rejects.toThrow(ForbiddenError);

      await expect(
        matricularAluno(null, { turmaId: TURMA_ID, alunoId: ALUNO_ID })
      ).rejects.toThrow(UnauthorizedError);

      expect(buscarTurmaPorId).not.toHaveBeenCalled();
      expect(upsertMatriculaAtiva).not.toHaveBeenCalled();
    });

    it('valida payload com Zod e lança ValidationError para IDs inválidos', async () => {
      const docente = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });

      await expect(
        matricularAluno(docente, { turmaId: 'id-invalido', alunoId: ALUNO_ID })
      ).rejects.toThrow(ValidationError);

      await expect(
        matricularAluno(docente, { turmaId: TURMA_ID, alunoId: 'nao-uuid' })
      ).rejects.toThrow(ValidationError);

      expect(buscarTurmaPorId).not.toHaveBeenCalled();
      expect(upsertMatriculaAtiva).not.toHaveBeenCalled();
    });

    it('exige acesso docente à turma (bloqueia professor sem vínculo e lança NotFoundError se turma não existe)', async () => {
      const professorExterno = criarAtor({ id: PROF_EXTERNO_ID, role: 'professor' });

      vi.mocked(buscarTurmaPorId).mockResolvedValueOnce(criarTurmaRow());
      vi.mocked(possuiVinculoDocenteAtivo).mockResolvedValueOnce(false);

      await expect(
        matricularAluno(professorExterno, { turmaId: TURMA_ID, alunoId: ALUNO_ID })
      ).rejects.toThrow(ForbiddenError);

      vi.mocked(buscarTurmaPorId).mockResolvedValueOnce(null);

      await expect(
        matricularAluno(professorExterno, { turmaId: TURMA_ID, alunoId: ALUNO_ID })
      ).rejects.toThrow(NotFoundError);

      expect(buscarAlunoAtivoPorId).not.toHaveBeenCalled();
      expect(upsertMatriculaAtiva).not.toHaveBeenCalled();
    });

    it('rejeita usuário inexistente, inativo ou não-aluno com NotFoundError', async () => {
      const docente = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());

      vi.mocked(buscarAlunoAtivoPorId).mockResolvedValueOnce(null);
      await expect(
        matricularAluno(docente, { turmaId: TURMA_ID, alunoId: ALUNO_ID })
      ).rejects.toThrow(NotFoundError);

      vi.mocked(buscarAlunoAtivoPorId).mockResolvedValueOnce({
        id: ALUNO_ID,
        nome: 'Aluno Inativo',
        role: 'aluno',
        ativo: false,
      });
      await expect(
        matricularAluno(docente, { turmaId: TURMA_ID, alunoId: ALUNO_ID })
      ).rejects.toThrow(NotFoundError);

      vi.mocked(buscarAlunoAtivoPorId).mockResolvedValueOnce({
        id: ALUNO_ID,
        nome: 'Outro Docente',
        role: 'professor',
        ativo: true,
      });
      await expect(
        matricularAluno(docente, { turmaId: TURMA_ID, alunoId: ALUNO_ID })
      ).rejects.toThrow(NotFoundError);

      expect(upsertMatriculaAtiva).not.toHaveBeenCalled();
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });

    it('faz upsert da matrícula ativa e registra auditoria matricula.matricular', async () => {
      const docente = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });
      const matriculaCriada = criarMatriculaRow();

      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(buscarAlunoAtivoPorId).mockResolvedValue({
        id: ALUNO_ID,
        nome: 'Maria Silva',
        role: 'aluno',
        ativo: true,
      });
      vi.mocked(upsertMatriculaAtiva).mockResolvedValue(matriculaCriada);

      const resultado = await matricularAluno(docente, {
        turmaId: TURMA_ID,
        alunoId: ALUNO_ID,
      });

      expect(resultado).toEqual(matriculaCriada);
      expect(upsertMatriculaAtiva).toHaveBeenCalledWith(TURMA_ID, ALUNO_ID);
      expect(registrarAuditoria).toHaveBeenCalledWith({
        atorId: PROF_TITULAR_ID,
        acao: 'matricula.matricular',
        entidade: 'matriculas',
        entidadeId: MATRICULA_ID,
        metadados: { turmaId: TURMA_ID, alunoId: ALUNO_ID },
      });
    });
  });

  describe('alterarStatusMatricula', () => {
    it('exige permissão turma:manage_own e acesso docente à turma', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const professorExterno = criarAtor({ id: PROF_EXTERNO_ID, role: 'professor' });

      await expect(
        alterarStatusMatricula(aluno, {
          turmaId: TURMA_ID,
          alunoId: ALUNO_ID,
          status: 'trancada',
        })
      ).rejects.toThrow(ForbiddenError);

      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(possuiVinculoDocenteAtivo).mockResolvedValue(false);

      await expect(
        alterarStatusMatricula(professorExterno, {
          turmaId: TURMA_ID,
          alunoId: ALUNO_ID,
          status: 'trancada',
        })
      ).rejects.toThrow(ForbiddenError);

      expect(atualizarStatusMatriculaDb).not.toHaveBeenCalled();
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });

    it('valida status com Zod e lança ValidationError para valor inválido', async () => {
      const docente = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });

      await expect(
        alterarStatusMatricula(docente, {
          turmaId: TURMA_ID,
          alunoId: ALUNO_ID,
          status: 'cancelada',
        })
      ).rejects.toThrow(ValidationError);

      expect(buscarTurmaPorId).not.toHaveBeenCalled();
      expect(atualizarStatusMatriculaDb).not.toHaveBeenCalled();
    });

    it('lança NotFoundError quando a matrícula não existe', async () => {
      const docente = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });

      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(atualizarStatusMatriculaDb).mockResolvedValue(null);

      await expect(
        alterarStatusMatricula(docente, {
          turmaId: TURMA_ID,
          alunoId: ALUNO_ID,
          status: 'removida',
        })
      ).rejects.toThrow(NotFoundError);

      expect(registrarAuditoria).not.toHaveBeenCalled();
    });

    it('atualiza status da matrícula e registra auditoria matricula.alterar_status', async () => {
      const docente = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });
      const atualizada = criarMatriculaRow({ status: 'concluida', encerradoEm: new Date() });

      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(atualizarStatusMatriculaDb).mockResolvedValue(atualizada);

      const resultado = await alterarStatusMatricula(docente, {
        turmaId: TURMA_ID,
        alunoId: ALUNO_ID,
        status: 'concluida',
      });

      expect(resultado).toEqual(atualizada);
      expect(atualizarStatusMatriculaDb).toHaveBeenCalledWith(TURMA_ID, ALUNO_ID, 'concluida');
      expect(registrarAuditoria).toHaveBeenCalledWith({
        atorId: PROF_TITULAR_ID,
        acao: 'matricula.alterar_status',
        entidade: 'matriculas',
        entidadeId: MATRICULA_ID,
        metadados: { turmaId: TURMA_ID, alunoId: ALUNO_ID, status: 'concluida' },
      });
    });
  });

  describe('listarAlunosPorTurma', () => {
    it('exige permissão turma:manage_own e acesso docente antes de consultar listarAlunosDaTurma', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const professorExterno = criarAtor({ id: PROF_EXTERNO_ID, role: 'professor' });

      await expect(listarAlunosPorTurma(aluno, TURMA_ID)).rejects.toThrow(ForbiddenError);

      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(possuiVinculoDocenteAtivo).mockResolvedValue(false);

      await expect(listarAlunosPorTurma(professorExterno, TURMA_ID)).rejects.toThrow(
        ForbiddenError
      );

      expect(listarAlunosDaTurma).not.toHaveBeenCalled();
    });

    it('consulta listarAlunosDaTurma quando docente tem acesso à turma', async () => {
      const docente = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });
      const alunosMock = [
        {
          matriculaId: MATRICULA_ID,
          status: 'ativa' as const,
          matriculadoEm: new Date(),
          alunoId: ALUNO_ID,
          nome: 'Maria Silva',
          login: 'maria.silva',
          email: 'maria@escola.edu.br',
          ativo: true,
          precisaTrocarSenha: false,
        },
      ];

      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(listarAlunosDaTurma).mockResolvedValue(alunosMock);

      const resultado = await listarAlunosPorTurma(docente, TURMA_ID);

      expect(resultado).toEqual(alunosMock);
      expect(listarAlunosDaTurma).toHaveBeenCalledWith(TURMA_ID);
    });
  });

  describe('listarMinhasTurmas', () => {
    it('exige permissão submissao:read_own e bloqueia professor, admin e não autenticado', async () => {
      const professor = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });
      const admin = criarAtor({ id: ADMIN_ID, role: 'admin' });

      await expect(listarMinhasTurmas(professor)).rejects.toThrow(ForbiddenError);
      await expect(listarMinhasTurmas(admin)).rejects.toThrow(ForbiddenError);
      await expect(listarMinhasTurmas(null)).rejects.toThrow(UnauthorizedError);

      expect(listarTurmasAtivasDoAluno).not.toHaveBeenCalled();
    });

    it('consulta listarTurmasAtivasDoAluno com actor.id para aluno autenticado', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const turmasMock = [
        {
          matriculaId: MATRICULA_ID,
          turmaId: TURMA_ID,
          nome: '3º Ano A',
          sala: 'Sala 12',
          periodoLetivo: '2026.2',
        },
      ];

      vi.mocked(listarTurmasAtivasDoAluno).mockResolvedValue(turmasMock);

      const resultado = await listarMinhasTurmas(aluno);

      expect(resultado).toEqual(turmasMock);
      expect(listarTurmasAtivasDoAluno).toHaveBeenCalledWith(ALUNO_ID);
    });
  });
});
