import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { DomainError, type SessionActor } from '@/src/core/auth';
import { buscarUsuarioPorAuthId } from '@/src/modules/usuarios/repository';

export async function createSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new DomainError(
      'Configuração pública do Supabase ausente no servidor.',
      'AUTH_CONFIG_ERROR',
      500
    );
  }

  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Em Server Components somente leitura, o refresh de sessão ocorre via Proxy/Middleware.
        }
      },
    },
  });
}

export async function obterSessionActor(): Promise<SessionActor | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    return null;
  }

  const usuario = await buscarUsuarioPorAuthId(data.user.id);
  if (!usuario) {
    return null;
  }

  return {
    id: usuario.id,
    authUserId: usuario.authUserId,
    nome: usuario.nome,
    role: usuario.role,
    ativo: usuario.ativo,
    precisaTrocarSenha: usuario.precisaTrocarSenha,
  };
}