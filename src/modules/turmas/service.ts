import {
  exigirPermissao,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type SessionActor,
} from '@/src/core/auth';
import { registrarAuditoria } from '@/src/modules/auditoria/service';
import {
  buscarDocenteAtivoPorId,
  buscarTurmaPorId,
  inserirTurma,
  listarTodasTurmasAtivas,
  listarTurmasDoProfessor,
  upsertVinculoDocente,
} from './repository';
import { criarTurmaSchema, vincularDocenteSchema } from './schema';

export async function listarTurmasVisiveis(actor: SessionActor | null) {
  const usuario = exigirPermissao(actor, 'turma:manage_own');

  if (usuario.role === 'admin') {
    return listarTodasTurmasAtivas();
  }

  return listarTurmasDoProfessor(usuario.id);
}

export async function criarTurma(actor: SessionActor | null, payload: unknown) {
  const usuario = exigirPermissao(actor, 'turma:manage_own');

  const parsed = criarTurmaSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados da turma inválidos.');
  }

  const { nome, sala, periodoLetivo, professorResponsavelId } = parsed.data;

  let responsavelId = usuario.id;

  if (professorResponsavelId && professorResponsavelId !== usuario.id) {
    if (usuario.role !== 'admin') {
      throw new ForbiddenError('Apenas administradores podem atribuir turma a outro docente.');
    }

    const docente = await buscarDocenteAtivoPorId(professorResponsavelId);
    if (!docente || !docente.ativo || docente.role === 'aluno') {
      throw new NotFoundError('Professor responsável não encontrado ou inativo.');
    }

    responsavelId = docente.id;
  }

  const turma = await inserirTurma({
    nome,
    sala,
    periodoLetivo,
    professorResponsavelId: responsavelId,
  });

  await registrarAuditoria({
    atorId: usuario.id,
    acao: 'turma.criar',
    entidade: 'turmas',
    entidadeId: turma.id,
    metadados: { nome: turma.nome, periodoLetivo: turma.periodoLetivo, responsavelId },
  });

  return turma;
}

export async function vincularDocenteATurma(actor: SessionActor | null, payload: unknown) {
  const admin = exigirPermissao(actor, 'turma:manage_substitutos');

  const parsed = vincularDocenteSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados de vínculo inválidos.');
  }

  const { turmaId, professorId, vinculo, validoAte } = parsed.data;

  const turma = await buscarTurmaPorId(turmaId);
  if (!turma || turma.deletedAt) {
    throw new NotFoundError('Turma não encontrada.');
  }

  if (turma.professorResponsavelId === professorId) {
    throw new ValidationError('Este docente já é o professor responsável pela turma.');
  }

  const docente = await buscarDocenteAtivoPorId(professorId);
  if (!docente || !docente.ativo || docente.role === 'aluno') {
    throw new NotFoundError('Professor não encontrado ou inativo.');
  }

  const registro = await upsertVinculoDocente({
    turmaId,
    professorId,
    vinculo,
    validoAte: validoAte ?? null,
    concedidoPorId: admin.id,
  });

  await registrarAuditoria({
    atorId: admin.id,
    acao: 'turma.vincular_docente',
    entidade: 'turma_docentes',
    entidadeId: registro.id,
    metadados: { turmaId, professorId, vinculo, validoAte: validoAte ?? null },
  });

  return registro;
}