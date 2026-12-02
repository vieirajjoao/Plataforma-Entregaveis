import { randomBytes } from 'node:crypto';
import { createClient, type SupabaseClient} from '@supabase/supabase-js';
import { DomainError } from './errors';

const ALFABETO_SENHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';

let adminClientCache: SupabaseClient | null = null;

function getSupabaseAdmin(): SupabaseClient {
  if (adminClientCache) return adminClientCache;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new DomainError(
      'Configuração do provedor de autenticação incompleta.',
      'AUTH_CONFIG_ERROR',
      500
    );
  }

  adminClientCache = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  return adminClientCache;
}

export function gerarSenhaTemporaria(tamanho = 12): string {
  let senha = '';
  for (const byte of randomBytes(tamanho)) {
    senha += ALFABETO_SENHA.charAt(byte % ALFABETO_SENHA.length);
  }
  return senha;
}

export async function criarContaAuth(email: string, password: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (error || !data.user) {
    throw new DomainError(
      `Falha ao criar conta no provedor de autenticação: ${error?.message ?? 'erro desconhecido'}`,
      'AUTH_PROVIDER_ERROR',
      502
    );
  }

  return data.user.id;
}

export async function atualizarSenhaAuth(authUserId: string, novaSenha: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.auth.admin.updateUserById(authUserId, {
    password: novaSenha,
  });

  if (error) {
    throw new DomainError(
      `Falha ao atualizar senha no provedor de autenticação: ${error.message}`,
      'AUTH_PROVIDER_ERROR',
      502
    );
  }
}

export async function deletarContaAuth(authUserId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase.auth.admin.deleteUser(authUserId);
}


export const DOMINIO_INTERNO_ALUNO = 'aluno.entregaveis.local'; // ajuste se já houver outra constante no arquivo

export function resolverEmailAutenticacao(identificador: string): string {
  const normalizado = identificador.trim().toLowerCase();
  if (normalizado.includes('@')) {
    return normalizado;
  }
  return `${normalizado}@${DOMINIO_INTERNO_ALUNO}`;
}

export async function gerarLinkRecuperacaoSenha(
  email: string,
  redirectTo: string
): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.admin.generateLink({
    type: 'recovery',
    email,
    options: { redirectTo },
  });

  const actionLink = data?.properties?.action_link;
  if (error || !actionLink) {
    throw new DomainError(
      `Falha ao gerar link de recuperação: ${error?.message ?? 'erro desconhecido'}`,
      'AUTH_PROVIDER_ERROR',
      502
    );
  }

  return actionLink;
}