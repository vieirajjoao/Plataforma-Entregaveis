import { db, exigirRegistro } from '@/src/core/db';
import { matriculas, turmaDocentes, turmas, usuarios } from '@/src/core/db/schemas';
import { and, asc, eq, gt, inArray, isNull, or } from 'drizzle-orm';

export async function buscarMatriculaAtiva(turmaId: string, alunoId: string) {
  const [matricula] = await db
    .select()
    .from(matriculas)
    .where(
      and(
        eq(matriculas.turmaId, turmaId),
        eq(matriculas.alunoId, alunoId),
        eq(matriculas.status, 'ativa')
      )
    )
    .limit(1);

  return matricula ?? null;
}

export async function buscarAlunoAtivoPorId(alunoId: string) {
  const [aluno] = await db
    .select({
      id: usuarios.id,
      nome: usuarios.nome,
      role: usuarios.role,
      ativo: usuarios.ativo,
    })
    .from(usuarios)
    .where(and(eq(usuarios.id, alunoId), isNull(usuarios.deletedAt)))
    .limit(1);

  return aluno ?? null;
}

export async function upsertMatriculaAtiva(turmaId: string, alunoId: string) {
  const [registro] = await db
    .insert(matriculas)
    .values({
      turmaId,
      alunoId,
      status: 'ativa',
      encerradoEm: null,
    })
    .onConflictDoUpdate({
      target: [matriculas.turmaId, matriculas.alunoId],
      set: {
        status: 'ativa',
        encerradoEm: null,
      },
    })
    .returning();

  return exigirRegistro(registro);
}

export async function atualizarStatusMatricula(
  turmaId: string,
  alunoId: string,
  status: 'ativa' | 'concluida' | 'trancada' | 'removida'
) {
  const [atualizada] = await db
    .update(matriculas)
    .set({
      status,
      encerradoEm: status === 'ativa' ? null : new Date(),
    })
    .where(and(eq(matriculas.turmaId, turmaId), eq(matriculas.alunoId, alunoId)))
    .returning();

  return atualizada ?? null;
}

export async function listarAlunosDaTurma(turmaId: string) {
  return db
    .select({
      matriculaId: matriculas.id,
      status: matriculas.status,
      matriculadoEm: matriculas.matriculadoEm,
      alunoId: usuarios.id,
      nome: usuarios.nome,
      login: usuarios.login,
      email: usuarios.email,
      ativo: usuarios.ativo,
      precisaTrocarSenha: usuarios.precisaTrocarSenha,
    })
    .from(matriculas)
    .innerJoin(usuarios, eq(matriculas.alunoId, usuarios.id))
    .where(and(eq(matriculas.turmaId, turmaId), isNull(usuarios.deletedAt)))
    .orderBy(asc(usuarios.nome));
}

export async function listarTurmasAtivasDoAluno(alunoId: string) {
  return db
    .select({
      matriculaId: matriculas.id,
      turmaId: turmas.id,
      nome: turmas.nome,
      sala: turmas.sala,
      periodoLetivo: turmas.periodoLetivo,
    })
    .from(matriculas)
    .innerJoin(turmas, eq(matriculas.turmaId, turmas.id))
    .where(
      and(
        eq(matriculas.alunoId, alunoId),
        eq(matriculas.status, 'ativa'),
        eq(turmas.ativa, true),
        isNull(turmas.deletedAt)
      )
    )
    .orderBy(asc(turmas.nome));
}

export async function alunoPertenceATurmaDoProfessor(
  alunoId: string,
  professorId: string
): Promise<boolean> {
  const agora = new Date();

  const vinculos = await db
    .select({ turmaId: turmaDocentes.turmaId })
    .from(turmaDocentes)
    .where(
      and(
        eq(turmaDocentes.professorId, professorId),
        eq(turmaDocentes.ativo, true),
        or(isNull(turmaDocentes.validoAte), gt(turmaDocentes.validoAte, agora))
      )
    );

  const turmasSubIds = vinculos.map((v) => v.turmaId);

  const filtroDocente =
    turmasSubIds.length > 0
      ? or(eq(turmas.professorResponsavelId, professorId), inArray(turmas.id, turmasSubIds))
      : eq(turmas.professorResponsavelId, professorId);

  const [match] = await db
    .select({ id: matriculas.id })
    .from(matriculas)
    .innerJoin(turmas, eq(matriculas.turmaId, turmas.id))
    .where(
      and(
        eq(matriculas.alunoId, alunoId),
        eq(matriculas.status, 'ativa'),
        isNull(turmas.deletedAt),
        filtroDocente
      )
    )
    .limit(1);

  return Boolean(match);
}