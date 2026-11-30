import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppShell } from '@/src/components/layout/AppShell';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';
import { AlunoTurmasWorkspace } from './AlunoTurmasWorkspace';

export const metadata: Metadata = {
  title: 'Painel do Aluno | Plataforma de Entregáveis',
  description: 'Acompanhe suas turmas, atividades publicadas e entregas.',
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
      title="Minhas turmas"
      subtitle="Consulte suas atividades publicadas e envie suas entregas."
      navItems={[{ label: 'Minhas turmas', href: '/aluno', active: true }]}
    >
      <AlunoTurmasWorkspace />
    </AppShell>
  );
}
