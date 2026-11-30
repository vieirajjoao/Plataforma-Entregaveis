import { db, exigirRegistro } from '@/src/core/db';
import { usuarios, matriculas } from '@/src/core/db/schemas';
import { and, asc, eq, isNull } from 'drizzle-orm';

export async function buscarUsuarioPorId(id: string) {
  const [usuario] = await db
    .select()
    .from(usuarios)
    .where(and(eq(usuarios.id, id), isNull(usuarios.deletedAt)))
    .limit(1);

  return usuario ?? null;
}

export async function buscarUsuarioPorAuthId(authUserId: string) {
  const [usuario] = await db
    .select()
    .from(usuarios)
    .where(and(eq(usuarios.authUserId, authUserId), isNull(usuarios.deletedAt)))
    .limit(1);

  return usuario ?? null;
}

export async function buscarUsuarioPorEmail(email: string) {
  const [usuario] = await db
    .select()
    .from(usuarios)
    .where(eq(usuarios.email, email.trim().toLowerCase()))
    .limit(1);

  return usuario ?? null;
}

export async function buscarUsuarioPorLogin(login: string) {
  const [usuario] = await db
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(eq(usuarios.login, login))
    .limit(1);

  return usuario ?? null;
}

export async function inserirUsuario(dados: {
  authUserId: string;
  nome: string;
  email: string | null;
  login: string | null;
  role: 'admin' | 'professor' | 'aluno';
  precisaTrocarSenha: boolean;
}) {
  const [criado] = await db.insert(usuarios).values(dados).returning();
  return exigirRegistro(criado);
}

export async function inserirAlunoComMatriculaOpcional(
  dados: {
    authUserId: string;
    nome: string;
    email: string | null;
    login: string | null;
    precisaTrocarSenha: boolean;
  },
  turmaId?: string
) {
  return db.transaction(async (tx) => {
    const [criado] = await tx
      .insert(usuarios)
      .values({
        ...dados,
        role: 'aluno',
      })
      .returning();

    const aluno = exigirRegistro(criado, 'Falha inesperada ao persistir aluno.');

    if (turmaId) {
      await tx
        .insert(matriculas)
        .values({
          turmaId,
          alunoId: aluno.id,
          status: 'ativa',
          encerradoEm: null,
        })
        .onConflictDoUpdate({
          target: [matriculas.turmaId, matriculas.alunoId],
          set: {
            status: 'ativa',
            encerradoEm: null,
          },
        });
    }

    return aluno;
  });
}

export async function marcarTrocaSenha(usuarioId: string, precisaTrocarSenha: boolean) {
  const [atualizado] = await db
    .update(usuarios)
    .set({ precisaTrocarSenha, updatedAt: new Date() })
    .where(eq(usuarios.id, usuarioId))
    .returning();

  return atualizado ?? null;
}

export async function atualizarStatusAtivo(usuarioId: string, ativo: boolean) {
  const [atualizado] = await db
    .update(usuarios)
    .set({ ativo, updatedAt: new Date() })
    .where(eq(usuarios.id, usuarioId))
    .returning();

  return atualizado ?? null;
}

export async function listarDocentes() {
  return db
    .select({
      id: usuarios.id,
      nome: usuarios.nome,
      email: usuarios.email,
      role: usuarios.role,
      ativo: usuarios.ativo,
      precisaTrocarSenha: usuarios.precisaTrocarSenha,
      createdAt: usuarios.createdAt,
    })
    .from(usuarios)
    .where(and(eq(usuarios.role, 'professor'), isNull(usuarios.deletedAt)))
    .orderBy(asc(usuarios.nome));
}