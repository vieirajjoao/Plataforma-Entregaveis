import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, NotFoundError, type SessionActor } from '@/src/core/auth';
import type { atividades, matriculas, turmas } from '@/src/core/db/schemas';

vi.mock('./repository', () => ({
  arquivarAtividadeDb: vi.fn(),
  atualizarAtividade: vi.fn(),
  buscarAtividadePorId: vi.fn(),
  inserirAtividade: vi.fn(),
  listarAtividadesPorTurma: vi.fn(),
}));

vi.mock('@/src/modules/matriculas/repository', () => ({
  buscarMatriculaAtiva: vi.fn(),
}));

vi.mock('@/src/modules/turmas/repository', () => ({
  buscarTurmaPorId: vi.fn(),
  possuiVinculoDocenteAtivo: vi.fn(),
}));

vi.mock('@/src/modules/auditoria/service', () => ({
  registrarAuditoria: vi.fn(),
}));

import { registrarAuditoria } from '@/src/modules/auditoria/service';
import { buscarMatriculaAtiva } from '@/src/modules/matriculas/repository';
import { buscarTurmaPorId, possuiVinculoDocenteAtivo } from '@/src/modules/turmas/repository';
import {
  arquivarAtividadeDb,
  atualizarAtividade as atualizarAtividadeDb,
  buscarAtividadePorId,
  inserirAtividade,
  listarAtividadesPorTurma,
} from './repository';
import {
  arquivarAtividade,
  atualizarAtividade,
  criarAtividade,
  listarAtividadesDaTurma,
} from './service';

type AtividadeRow = typeof atividades.$inferSelect;
type TurmaRow = typeof turmas.$inferSelect;
type MatriculaRow = typeof matriculas.$inferSelect;

const TURMA_ID = '11111111-1111-4111-8111-111111111111';
const ATIVIDADE_ID = '22222222-2222-4222-8222-222222222222';
const PROF_TITULAR_ID = '33333333-3333-4333-8333-333333333333';
const PROF_EXTERNO_ID = '44444444-4444-4444-8444-444444444444';
const ALUNO_ID = '55555555-5555-4555-8555-555555555555';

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
    sala: 'Sala 05',
    periodoLetivo: '2026.2',
    professorResponsavelId: PROF_TITULAR_ID,
    ativa: true,
    createdAt: agora,
    updatedAt: agora,
    deletedAt: null,
    ...overrides,
  };
}

function criarAtividadeRow(overrides: Partial<AtividadeRow> = {}): AtividadeRow {
  const agora = new Date();
  return {
    id: ATIVIDADE_ID,
    turmaId: TURMA_ID,
    criadoPorId: PROF_TITULAR_ID,
    titulo: 'Lista de Exercícios 1',
    descricao: 'Resolva os exercícios 1 a 5.',
    dataLimite: null,
    permiteAtraso: true,
    status: 'publicada',
    createdAt: agora,
    updatedAt: agora,
    deletedAt: null,
    ...overrides,
  };
}

function criarMatriculaRow(): MatriculaRow {
  return {
    id: '66666666-6666-4666-8666-666666666666',
    turmaId: TURMA_ID,
    alunoId: ALUNO_ID,
    status: 'ativa',
    matriculadoEm: new Date(),
    encerradoEm: null,
  };
}

describe('modules/atividades/service', () => {
  describe('listarAtividadesDaTurma', () => {
    it('chama listarAtividadesPorTurma com somenteVisiveisAluno = true para aluno matriculado', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const atividadesMock = [criarAtividadeRow()];

      vi.mocked(buscarMatriculaAtiva).mockResolvedValue(criarMatriculaRow());
      vi.mocked(listarAtividadesPorTurma).mockResolvedValue(atividadesMock);

      const resultado = await listarAtividadesDaTurma(aluno, TURMA_ID);

      expect(resultado).toEqual(atividadesMock);
      expect(buscarMatriculaAtiva).toHaveBeenCalledWith(TURMA_ID, ALUNO_ID);
      expect(listarAtividadesPorTurma).toHaveBeenCalledWith(TURMA_ID, true);
    });

    it('lança ForbiddenError para aluno não matriculado na turma', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      vi.mocked(buscarMatriculaAtiva).mockResolvedValue(null as never);

      await expect(listarAtividadesDaTurma(aluno, TURMA_ID)).rejects.toThrow(ForbiddenError);
      expect(listarAtividadesPorTurma).not.toHaveBeenCalled();
    });

    it('chama listarAtividadesPorTurma com somenteVisiveisAluno = false para docente autorizado', async () => {
      const docente = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });
      const atividadesMock = [criarAtividadeRow({ status: 'rascunho' })];

      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(listarAtividadesPorTurma).mockResolvedValue(atividadesMock);

      const resultado = await listarAtividadesDaTurma(docente, TURMA_ID);

      expect(resultado).toEqual(atividadesMock);
      expect(listarAtividadesPorTurma).toHaveBeenCalledWith(TURMA_ID, false);
    });

    it('bloqueia professor sem vínculo na turma com ForbiddenError', async () => {
      const professorExterno = criarAtor({ id: PROF_EXTERNO_ID, role: 'professor' });
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(possuiVinculoDocenteAtivo).mockResolvedValue(false);

      await expect(listarAtividadesDaTurma(professorExterno, TURMA_ID)).rejects.toThrow(
        ForbiddenError
      );
      expect(listarAtividadesPorTurma).not.toHaveBeenCalled();
    });
  });

  describe('criarAtividade', () => {
    it('bloqueia professor sem acesso à turma com ForbiddenError', async () => {
      const professorExterno = criarAtor({ id: PROF_EXTERNO_ID, role: 'professor' });
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(possuiVinculoDocenteAtivo).mockResolvedValue(false);

      await expect(
        criarAtividade(professorExterno, {
          turmaId: TURMA_ID,
          titulo: 'Trabalho 1',
          descricao: 'Entregar PDF',
        })
      ).rejects.toThrow(ForbiddenError);

      expect(inserirAtividade).not.toHaveBeenCalled();
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });

    it('cria atividade e grava auditoria para docente autorizado', async () => {
      const docente = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });
      const atividadeCriada = criarAtividadeRow({ titulo: 'Trabalho 1' });

      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(inserirAtividade).mockResolvedValue(atividadeCriada);

      const resultado = await criarAtividade(docente, {
        turmaId: TURMA_ID,
        titulo: 'Trabalho 1',
        descricao: 'Entregar PDF',
        permiteAtraso: false,
        status: 'publicada',
      });

      expect(resultado).toEqual(atividadeCriada);
      expect(inserirAtividade).toHaveBeenCalledWith({
        turmaId: TURMA_ID,
        criadoPorId: PROF_TITULAR_ID,
        titulo: 'Trabalho 1',
        descricao: 'Entregar PDF',
        dataLimite: null,
        permiteAtraso: false,
        status: 'publicada',
      });
      expect(registrarAuditoria).toHaveBeenCalledWith({
        atorId: PROF_TITULAR_ID,
        acao: 'atividade.criar',
        entidade: 'atividades',
        entidadeId: ATIVIDADE_ID,
        metadados: { turmaId: TURMA_ID, titulo: 'Trabalho 1', status: 'publicada' },
      });
    });
  });

  describe('atualizarAtividade', () => {
    it('bloqueia professor sem vínculo na turma da atividade', async () => {
      const professorExterno = criarAtor({ id: PROF_EXTERNO_ID, role: 'professor' });
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(possuiVinculoDocenteAtivo).mockResolvedValue(false);

      await expect(
        atualizarAtividade(professorExterno, {
          atividadeId: ATIVIDADE_ID,
          titulo: 'Novo título',
        })
      ).rejects.toThrow(ForbiddenError);

      expect(atualizarAtividadeDb).not.toHaveBeenCalled();
    });

    it('atualiza atividade e grava auditoria para docente autorizado', async () => {
      const docente = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });
      const atualizada = criarAtividadeRow({ status: 'encerrada' });

      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(atualizarAtividadeDb).mockResolvedValue(atualizada);

      const resultado = await atualizarAtividade(docente, {
        atividadeId: ATIVIDADE_ID,
        status: 'encerrada',
      });

      expect(resultado).toEqual(atualizada);
      expect(registrarAuditoria).toHaveBeenCalledWith({
        atorId: PROF_TITULAR_ID,
        acao: 'atividade.atualizar',
        entidade: 'atividades',
        entidadeId: ATIVIDADE_ID,
        metadados: { status: 'encerrada' },
      });
    });
  });

  describe('arquivarAtividade', () => {
    it('lança NotFoundError quando a atividade não existe', async () => {
      const docente = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });
      vi.mocked(buscarAtividadePorId).mockResolvedValue(null as never);

      await expect(arquivarAtividade(docente, ATIVIDADE_ID)).rejects.toThrow(NotFoundError);
    });

    it('bloqueia professor sem vínculo na turma ao tentar arquivar', async () => {
      const professorExterno = criarAtor({ id: PROF_EXTERNO_ID, role: 'professor' });
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(possuiVinculoDocenteAtivo).mockResolvedValue(false);

      await expect(arquivarAtividade(professorExterno, ATIVIDADE_ID)).rejects.toThrow(
        ForbiddenError
      );
      expect(arquivarAtividadeDb).not.toHaveBeenCalled();
    });

    it('arquiva atividade e grava auditoria para docente autorizado', async () => {
      const docente = criarAtor({ id: PROF_TITULAR_ID, role: 'professor' });
      const arquivada = criarAtividadeRow({ status: 'encerrada', deletedAt: new Date() });

      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(arquivarAtividadeDb).mockResolvedValue(arquivada);

      const resultado = await arquivarAtividade(docente, ATIVIDADE_ID);

      expect(resultado).toEqual(arquivada);
      expect(arquivarAtividadeDb).toHaveBeenCalledWith(ATIVIDADE_ID);
      expect(registrarAuditoria).toHaveBeenCalledWith({
        atorId: PROF_TITULAR_ID,
        acao: 'atividade.arquivar',
        entidade: 'atividades',
        entidadeId: ATIVIDADE_ID,
      });
    });
  });
});
