import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppShell } from '@/src/components/layout/AppShell';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';
import { obterNavItemsDocente } from './nav';
import { ProfessorTurmasWorkspace } from './ProfessorTurmasWorkspace';

export const metadata: Metadata = {
  title: 'Painel do Professor | Plataforma de Entregáveis',
  description: 'Gestão de turmas, atividades e revisão de entregas.',
};

export default async function ProfessorPage() {
  const actor = await obterSessionActor();

  if (!actor || !actor.ativo) {
    redirect('/entrar');
  }

  if (actor.precisaTrocarSenha) {
    redirect('/trocar-senha');
  }

  if (actor.role !== 'professor' && actor.role !== 'admin') {
    redirect(obterRotaInicialPorRole(actor.role));
  }

  return (
    <AppShell
      actor={actor}
      title="Painel docente"
      subtitle="Acompanhe suas turmas, publique atividades e revise entregas dos alunos."
      navItems={obterNavItemsDocente(actor.role)}
    >
      <ProfessorTurmasWorkspace actorId={actor.id} actorRole={actor.role} />
    </AppShell>
  );
}
