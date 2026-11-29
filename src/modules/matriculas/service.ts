import {
  exigirPermissao,
  NotFoundError,
  ValidationError,
  type SessionActor,
} from '@/src/core/auth';
import { registrarAuditoria } from '@/src/modules/auditoria/service';
import { exigirAcessoDocenteTurma } from '@/src/modules/turmas/policy';
import {
  atualizarStatusMatricula as atualizarStatusMatriculaDb,
  buscarAlunoAtivoPorId,
  listarAlunosDaTurma,
  listarTurmasAtivasDoAluno,
  upsertMatriculaAtiva,
} from './repository';
import { alterarStatusMatriculaSchema, matricularAlunoSchema } from './schema';

export async function matricularAluno(actor: SessionActor | null, payload: unknown) {
  const usuario = exigirPermissao(actor, 'turma:manage_own');

  const parsed = matricularAlunoSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados de matrícula inválidos.');
  }

  const { turmaId, alunoId } = parsed.data;
  await exigirAcessoDocenteTurma(usuario, turmaId);

  const aluno = await buscarAlunoAtivoPorId(alunoId);
  if (!aluno || !aluno.ativo || aluno.role !== 'aluno') {
    throw new NotFoundError('Aluno não encontrado ou inativo.');
  }

  const matricula = await upsertMatriculaAtiva(turmaId, alunoId);

  await registrarAuditoria({
    atorId: usuario.id,
    acao: 'matricula.matricular',
    entidade: 'matriculas',
    entidadeId: matricula.id,
    metadados: { turmaId, alunoId },
  });

  return matricula;
}

export async function alterarStatusMatricula(actor: SessionActor | null, payload: unknown) {
  const usuario = exigirPermissao(actor, 'turma:manage_own');

  const parsed = alterarStatusMatriculaSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
  }

  const { turmaId, alunoId, status } = parsed.data;
  await exigirAcessoDocenteTurma(usuario, turmaId);

  const atualizada = await atualizarStatusMatriculaDb(turmaId, alunoId, status);
  if (!atualizada) {
    throw new NotFoundError('Matrícula não encontrada.');
  }

  await registrarAuditoria({
    atorId: usuario.id,
    acao: 'matricula.alterar_status',
    entidade: 'matriculas',
    entidadeId: atualizada.id,
    metadados: { turmaId, alunoId, status },
  });

  return atualizada;
}

export async function listarAlunosPorTurma(actor: SessionActor | null, turmaId: string) {
  const usuario = exigirPermissao(actor, 'turma:manage_own');
  await exigirAcessoDocenteTurma(usuario, turmaId);

  return listarAlunosDaTurma(turmaId);
}

export async function listarMinhasTurmas(actor: SessionActor | null) {
  const aluno = exigirPermissao(actor, 'submissao:read_own');
  return listarTurmasAtivasDoAluno(aluno.id);
}