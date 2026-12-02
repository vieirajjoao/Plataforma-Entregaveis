import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppShell } from '@/src/components/layout/AppShell';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';
import { AlunoFeedWorkspace } from './AlunoFeedWorkspace';
import { obterNavItemsAluno } from './nav';

export const metadata: Metadata = {
  title: 'Feed do Aluno | Plataforma de Entregáveis',
  description: 'Acompanhe as atividades mais recentes das suas turmas.',
};

export default async function AlunoPage() {
  const actor = await obterSessionActor();

  if (!actor || !actor.ativo) {
    redirect('/entrar');
  }

  if (actor.precisaTrocarSenha) {
    redirect('/trocar-senha');
  }

  if (actor.role !== 'aluno') {
    redirect(obterRotaInicialPorRole(actor.role));
  }

  return (
    <AppShell
      actor={actor}
      title="Feed de atividades"
      subtitle="Veja as atividades publicadas recentemente em todas as suas turmas."
      navItems={obterNavItemsAluno('feed')}
    >
      <AlunoFeedWorkspace />
    </AppShell>
  );
}
