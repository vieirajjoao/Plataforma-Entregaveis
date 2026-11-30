import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '@/src/components/layout/AppShell';
import { Alert } from '@/src/components/ui';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';
import { listarTurmasVisiveis } from '@/src/modules/turmas/service';
import { obterNavItemsDocente } from '../../nav';
import { TurmaDetalheWorkspace } from './TurmaDetalheWorkspace';

export const metadata: Metadata = {
  title: 'Gerenciar Turma | Plataforma de Entregáveis',
  description: 'Gestão de atividades, alunos e docentes da turma.',
};

interface TurmaDetalhePageProps {
  params: Promise<{ id: string }>;
}

export default async function TurmaDetalhePage({ params }: TurmaDetalhePageProps) {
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
  const turma = turmasVisiveis.find((item) => item.id === id);

  if (!turma) {
    return (
      <AppShell
        actor={actor}
        title="Turma não encontrada"
        subtitle="Não foi possível localizar a turma solicitada."
        navItems={obterNavItemsDocente(actor.role)}
      >
        <div className="space-y-4">
          <Alert variant="error">
            Esta turma não existe, foi arquivada ou você não possui permissão docente para
            acessá-la.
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
      title={turma.nome}
      subtitle={`Sala ${turma.sala} · Período ${turma.periodoLetivo}`}
      navItems={obterNavItemsDocente(actor.role)}
    >
      <TurmaDetalheWorkspace
        turma={{
          id: turma.id,
          nome: turma.nome,
          sala: turma.sala,
          periodoLetivo: turma.periodoLetivo,
          professorResponsavelId: turma.professorResponsavelId,
        }}
        actorId={actor.id}
        actorRole={actor.role}
      />
    </AppShell>
  );
}
