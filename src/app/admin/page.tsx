import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppShell } from '@/src/components/layout/AppShell';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';
import { AdminWorkspace } from './AdminWorkspace';

export const metadata: Metadata = {
  title: 'Painel da Coordenação | Plataforma de Entregáveis',
  description: 'Gestão de professores e auditoria da Plataforma de Entregáveis.',
};

export default async function AdminPage() {
  const actor = await obterSessionActor();

  if (!actor || !actor.ativo) {
    redirect('/entrar');
  }

  if (actor.precisaTrocarSenha) {
    redirect('/trocar-senha');
  }

  if (actor.role !== 'admin') {
    redirect(obterRotaInicialPorRole(actor.role));
  }

  return (
    <AppShell
      actor={actor}
      title="Painel da Coordenação"
      subtitle="Gerencie contas de professores e acompanhe os registros de auditoria."
      navItems={[
        { label: 'Administração', href: '/admin', active: true },
        { label: 'Painel docente', href: '/professor' },
      ]}
    >
      <AdminWorkspace />
    </AppShell>
  );
}
