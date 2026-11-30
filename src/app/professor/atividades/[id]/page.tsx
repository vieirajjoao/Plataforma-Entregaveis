import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '@/src/components/layout/AppShell';
import { Alert } from '@/src/components/ui';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';
import { listarAtividadesDaTurma } from '@/src/modules/atividades/service';
import { listarTurmasVisiveis } from '@/src/modules/turmas/service';
import { obterNavItemsDocente } from '../../nav';
import { AtividadeSubmissoesWorkspace } from './AtividadeSubmissoesWorkspace';

export const metadata: Metadata = {
  title: 'Revisão de Submissões | Plataforma de Entregáveis',
  description: 'Acompanhamento e revisão das entregas enviadas pelos alunos.',
};

interface AtividadeSubmissoesPageProps {
  params: Promise<{ id: string }>;
}

export default async function AtividadeSubmissoesPage({
  params,
}: AtividadeSubmissoesPageProps) {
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

  const { id } = await params;
  const turmasVisiveis = await listarTurmasVisiveis(actor);
  const atividadesPorTurma = await Promise.all(
    turmasVisiveis.map(async (turma) => ({
      turma,
      atividades: await listarAtividadesDaTurma(actor, turma.id),
    }))
  );

  let encontrada: {
    turmaId: string;
    turmaNome: string;
    atividade: (typeof atividadesPorTurma)[number]['atividades'][number];
  } | null = null;

  for (const bloco of atividadesPorTurma) {
    const match = bloco.atividades.find((item) => item.id === id);
    if (match) {
      encontrada = {
        turmaId: bloco.turma.id,
        turmaNome: bloco.turma.nome,
        atividade: match,
      };
      break;
    }
  }

  if (!encontrada) {
    return (
      <AppShell
        actor={actor}
        title="Atividade não encontrada"
        subtitle="Não foi possível localizar a atividade solicitada."
        navItems={obterNavItemsDocente(actor.role)}
      >
        <div className="space-y-4">
          <Alert variant="error">
            Esta atividade não existe, foi arquivada ou você não possui permissão docente
            para visualizá-la.
          </Alert>
          <Link
            href="/professor"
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
      title="Revisão de submissões"
      subtitle={`${encontrada.turmaNome} · ${encontrada.atividade.titulo}`}
      navItems={obterNavItemsDocente(actor.role)}
    >
      <AtividadeSubmissoesWorkspace
        atividade={{
          id: encontrada.atividade.id,
          turmaId: encontrada.turmaId,
          turmaNome: encontrada.turmaNome,
          titulo: encontrada.atividade.titulo,
          descricao: encontrada.atividade.descricao,
          dataLimite: encontrada.atividade.dataLimite
            ? encontrada.atividade.dataLimite.toISOString()
            : null,
          permiteAtraso: encontrada.atividade.permiteAtraso,
          status: encontrada.atividade.status,
        }}
      />
    </AppShell>
  );
}
