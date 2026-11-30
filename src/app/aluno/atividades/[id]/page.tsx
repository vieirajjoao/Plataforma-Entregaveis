import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '@/src/components/layout/AppShell';
import { Alert } from '@/src/components/ui';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';
import { listarAtividadesDaTurma } from '@/src/modules/atividades/service';
import { listarMinhasTurmas } from '@/src/modules/matriculas/service';
import { obterNavItemsAluno } from '../../nav';
import { AlunoAtividadeWorkspace } from './AlunoAtividadeWorkspace';

export const metadata: Metadata = {
  title: 'Atividade | Plataforma de Entregáveis',
  description: 'Consulte as orientações da atividade e envie sua entrega.',
};

interface AlunoAtividadePageProps {
  params: Promise<{ id: string }>;
}

async function carregarAtividadeDoAluno(
  actor: NonNullable<Awaited<ReturnType<typeof obterSessionActor>>>,
  atividadeId: string
) {
  const minhasTurmas = await listarMinhasTurmas(actor);
  const atividadesPorTurma = await Promise.all(
    minhasTurmas.map(async (turma) => ({
      turma,
      atividades: await listarAtividadesDaTurma(actor, turma.turmaId),
    }))
  );

  for (const bloco of atividadesPorTurma) {
    const match = bloco.atividades.find(
      (item) => item.id === atividadeId && item.status !== 'rascunho'
    );
    if (match) {
      const prazoEncerrado = Boolean(
        match.dataLimite && match.dataLimite.getTime() < Date.now()
      );

      return {
        id: match.id,
        turmaId: bloco.turma.turmaId,
        turmaNome: bloco.turma.nome,
        titulo: match.titulo,
        descricao: match.descricao,
        dataLimite: match.dataLimite ? match.dataLimite.toISOString() : null,
        permiteAtraso: match.permiteAtraso,
        status: (match.status === 'encerrada' ? 'encerrada' : 'publicada') as
          | 'publicada'
          | 'encerrada',
        prazoEncerrado,
      };
    }
  }

  return null;
}

export default async function AlunoAtividadePage({ params }: AlunoAtividadePageProps) {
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
  const atividade = await carregarAtividadeDoAluno(actor, id);

  if (!atividade) {
    return (
      <AppShell
        actor={actor}
        title="Atividade indisponível"
        subtitle="Não foi possível localizar a atividade solicitada."
        navItems={obterNavItemsAluno('feed')}
      >
        <div className="space-y-4">
          <Alert variant="error">
            Esta atividade não existe, ainda não foi publicada ou pertence a uma turma em
            que você não está matriculado.
          </Alert>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/aluno"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50"
            >
              Voltar para o Feed
            </Link>
            <Link
              href="/aluno/turmas"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50"
            >
              Ver minhas turmas
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      actor={actor}
      title={atividade.titulo}
      subtitle={atividade.turmaNome}
      navItems={obterNavItemsAluno('feed')}
    >
      <AlunoAtividadeWorkspace atividade={atividade} />
    </AppShell>
  );
}
