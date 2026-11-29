import * as dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { usuarios } from '../src/core/db/schemas';

dotenv.config({ path: '.env' });

async function main() {
  const databaseUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  const nome = process.env.SEED_ADMIN_NOME?.trim();
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!databaseUrl || !supabaseUrl || !serviceRoleKey) {
    throw new Error('Variáveis do banco ou Supabase não configuradas no ambiente.');
  }

  if (!nome || !email || !password || password.length < 8) {
    throw new Error(
      'Informe SEED_ADMIN_NOME, SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD (mín. 8 caracteres).'
    );
  }

  const client = postgres(databaseUrl, { prepare: false, max: 1 });
  const db = drizzle({ client });
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

  try {
    const [existente] = await db
      .select({ id: usuarios.id, role: usuarios.role })
      .from(usuarios)
      .where(eq(usuarios.email, email))
      .limit(1);

    if (existente) {
      console.log(`Usuário já existe em public.usuarios (role: ${existente.role}). Nada a fazer.`);
      return;
    }

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error || !data.user) {
      throw new Error(`Falha ao criar admin no Supabase Auth: ${error?.message ?? 'desconhecida'}`);
    }

    try {
      await db.insert(usuarios).values({
        authUserId: data.user.id,
        nome,
        email,
        role: 'admin',
        precisaTrocarSenha: false,
        ativo: true,
      });
    } catch (dbErr) {
      await supabaseAdmin.auth.admin.deleteUser(data.user.id);
      throw dbErr;
    }

    console.log('Administrador inicial criado com sucesso.');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Erro no seed de administrador:', err instanceof Error ? err.message : err);
  process.exit(1);
});