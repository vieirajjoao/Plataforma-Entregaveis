import { ForbiddenError, NotFoundError, type SessionActor } from '@/src/core/auth';
import { buscarTurmaPorId, possuiVinculoDocenteAtivo } from './repository';

export async function exigirAcessoDocenteTurma(actor: SessionActor, turmaId: string) {
  const turma = await buscarTurmaPorId(turmaId);

  if (!turma || turma.deletedAt) {
    throw new NotFoundError('Turma não encontrada.');
  }

  if (actor.role === 'admin') {
    return turma;
  }

  if (actor.role !== 'professor') {
    throw new ForbiddenError('Apenas docentes ou administradores podem gerenciar turmas.');
  }

  if (turma.professorResponsavelId === actor.id) {
    return turma;
  }

  const temVinculo = await possuiVinculoDocenteAtivo(turma.id, actor.id);

  if (!temVinculo) {
    throw new ForbiddenError('Você não tem permissão para acessar esta turma.');
  }

  return turma;
}