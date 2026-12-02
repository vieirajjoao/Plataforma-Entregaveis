import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '@/src/components/layout/AppShell';
import { Alert } from '@/src/components/ui';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';
import { listarMinhasTurmas } from '@/src/modules/matriculas/service';
import { obterNavItemsAluno } from '../../nav';
import { AlunoTurmaDetalheWorkspace } from './AlunoTurmaDetalheWorkspace';

export const metadata: Metadata = {
  title: 'Turma | Plataforma de Entregáveis',
  description: 'Acompanhe as atividades publicadas nesta turma.',
};

interface AlunoTurmaDetalhePageProps {
  params: Promise<{ id: string }>;
}

export default async function AlunoTurmaDetalhePage({
  params,
}: AlunoTurmaDetalhePageProps) {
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

  const { id } = await params;
  const minhasTurmas = await listarMinhasTurmas(actor);
  const turma = minhasTurmas.find((item) => item.turmaId === id);

  if (!turma) {
    return (
      <AppShell
        actor={actor}
        title="Turma indisponível"
        subtitle="Não foi possível localizar a turma solicitada."
        navItems={obterNavItemsAluno('turmas')}
      >
        <div className="space-y-4">
          <Alert variant="error">
            Esta turma não existe, foi arquivada ou você não possui matrícula ativa nela.
          </Alert>
          <Link
            href="/aluno/turmas"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50"
          >
            Voltar para Minhas turmas
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      actor={actor}
      title={turma.nome}
      subtitle={`Sala ${turma.sala} · Período ${turma.periodoLetivo}`}
      navItems={obterNavItemsAluno('turmas')}
    >
      <AlunoTurmaDetalheWorkspace
        turma={{
          turmaId: turma.turmaId,
          nome: turma.nome,
          sala: turma.sala,
          periodoLetivo: turma.periodoLetivo,
        }}
      />
    </AppShell>
  );
}
