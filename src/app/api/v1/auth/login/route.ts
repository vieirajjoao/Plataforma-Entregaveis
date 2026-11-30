import { NextResponse } from 'next/server';
import {
  ForbiddenError,
  resolverEmailAutenticacao,
  UnauthorizedError,
  ValidationError,
  type SessionActor,
} from '@/src/core/auth';
import { lerJsonBody, withApiHandler } from '@/src/lib/http';
import { createSupabaseServerClient } from '@/src/lib/session';
import { buscarUsuarioPorAuthId } from '@/src/modules/usuarios/repository';
import { loginSchema } from '@/src/modules/usuarios/schema';

export const POST = withApiHandler(async (request) => {
  const body = await lerJsonBody(request);
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados de login inválidos.');
  }

  const emailAuth = resolverEmailAutenticacao(parsed.data.identificador);
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: emailAuth,
    password: parsed.data.senha,
  });

  if (error || !data.user) {
    throw new UnauthorizedError('Credenciais inválidas.');
  }

  const usuario = await buscarUsuarioPorAuthId(data.user.id);

  // Se a conta não existir no banco de domínio ou estiver inativa, revoga o cookie imediatamente.
  if (!usuario) {
    await supabase.auth.signOut();
    throw new UnauthorizedError('Credenciais inválidas.');
  }

  if (!usuario.ativo) {
    await supabase.auth.signOut();
    throw new ForbiddenError('Sua conta está desativada. Procure a coordenação.');
  }

  const actor: SessionActor = {
    id: usuario.id,
    authUserId: usuario.authUserId,
    nome: usuario.nome,
    role: usuario.role,
    ativo: usuario.ativo,
    precisaTrocarSenha: usuario.precisaTrocarSenha,
  };

  return NextResponse.json({ data: actor }, { status: 200 });
});