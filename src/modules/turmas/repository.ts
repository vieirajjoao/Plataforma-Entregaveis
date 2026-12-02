import { db, exigirRegistro } from '@/src/core/db';
import { turmaDocentes, turmas, usuarios } from '@/src/core/db/schemas';
import { and, asc, eq, gt, inArray, isNull, or } from 'drizzle-orm';

export async function buscarTurmaPorId(turmaId: string) {
  const [turma] = await db
    .select()
    .from(turmas)
    .where(eq(turmas.id, turmaId))
    .limit(1);

  return turma ?? null;
}

export async function buscarDocenteAtivoPorId(usuarioId: string) {
  const [usuario] = await db
    .select({ id: usuarios.id, role: usuarios.role, ativo: usuarios.ativo })
    .from(usuarios)
    .where(and(eq(usuarios.id, usuarioId), isNull(usuarios.deletedAt)))
    .limit(1);

  return usuario ?? null;
}

export async function possuiVinculoDocenteAtivo(turmaId: string, professorId: string) {
  const agora = new Date();

  const [vinculo] = await db
    .select({ id: turmaDocentes.id })
    .from(turmaDocentes)
    .where(
      and(
        eq(turmaDocentes.turmaId, turmaId),
        eq(turmaDocentes.professorId, professorId),
        eq(turmaDocentes.ativo, true),
        or(isNull(turmaDocentes.validoAte), gt(turmaDocentes.validoAte, agora))
      )
    )
    .limit(1);

  return Boolean(vinculo);
}

export async function listarTodasTurmasAtivas() {
  return db
    .select()
    .from(turmas)
    .where(and(eq(turmas.ativa, true), isNull(turmas.deletedAt)))
    .orderBy(asc(turmas.nome));
}

export async function listarTurmasDoProfessor(professorId: string) {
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

  const turmasVinculadasIds = vinculos.map((v) => v.turmaId);

  const filtroAcesso =
    turmasVinculadasIds.length > 0
      ? or(
          eq(turmas.professorResponsavelId, professorId),
          inArray(turmas.id, turmasVinculadasIds)
        )
      : eq(turmas.professorResponsavelId, professorId);

  return db
    .select()
    .from(turmas)
    .where(and(eq(turmas.ativa, true), isNull(turmas.deletedAt), filtroAcesso))
    .orderBy(asc(turmas.nome));
}

export async function inserirTurma(dados: {
  nome: string;
  sala: string;
  periodoLetivo: string;
  professorResponsavelId: string;
}) {
  const [criada] = await db.insert(turmas).values(dados).returning();
  return exigirRegistro(criada);
}

export async function upsertVinculoDocente(dados: {
  turmaId: string;
  professorId: string;
  vinculo: 'substituto' | 'auxiliar';
  validoAte: Date | null;
  concedidoPorId: string;
}) {
  const [registro] = await db
    .insert(turmaDocentes)
    .values({
      ...dados,
      ativo: true,
    })
    .onConflictDoUpdate({
      target: [turmaDocentes.turmaId, turmaDocentes.professorId],
      set: {
        vinculo: dados.vinculo,
        validoAte: dados.validoAte,
        ativo: true,
        concedidoPorId: dados.concedidoPorId,
      },
    })
    .returning();

  return exigirRegistro(registro);
}