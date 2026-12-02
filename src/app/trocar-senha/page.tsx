import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthShell } from '@/src/components/layout/AuthShell';
import { LogoutButton } from '@/src/components/layout/LogoutButton';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';
import { TrocarSenhaForm } from './TrocarSenhaForm';

export const metadata: Metadata = {
  title: 'Trocar senha | Plataforma de Entregáveis',
  description: 'Defina sua nova senha pessoal para concluir o primeiro acesso.',
};

export default async function TrocarSenhaPage() {
  const actor = await obterSessionActor();

  if (!actor || !actor.ativo) {
    redirect('/entrar');
  }

  if (!actor.precisaTrocarSenha) {
    redirect(obterRotaInicialPorRole(actor.role));
  }

  return (
    <AuthShell
      title="Defina sua nova senha"
      description="Por segurança, você precisa criar uma senha pessoal antes de acessar a plataforma."
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="truncate text-xs text-zinc-500" title={actor.nome}>
            Conectado como <span className="font-medium text-zinc-700">{actor.nome}</span>
          </p>
          <LogoutButton variant="secondary" size="sm" />
        </div>
      }
    >
      <TrocarSenhaForm />
    </AuthShell>
  );
}
