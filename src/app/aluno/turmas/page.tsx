import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppShell } from '@/src/components/layout/AppShell';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';
import { obterNavItemsAluno } from '../nav';
import { AlunoTurmasListWorkspace } from './AlunoTurmasListWorkspace';

export const metadata: Metadata = {
  title: 'Minhas Turmas | Plataforma de Entregáveis',
  description: 'Veja todas as turmas em que você está matriculado.',
};

export default async function AlunoTurmasPage() {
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
      title="Minhas turmas"
      subtitle="Selecione uma turma para acompanhar suas atividades e entregas."
      navItems={obterNavItemsAluno('turmas')}
    >
      <AlunoTurmasListWorkspace />
    </AppShell>
  );
}
