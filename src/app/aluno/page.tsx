import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppShell } from '@/src/components/layout/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader } from '@/src/components/ui';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';

export const metadata: Metadata = {
  title: 'Painel do Aluno | Plataforma de Entregáveis',
  description: 'Área do aluno para acompanhamento de turmas, atividades e entregas.',
};

const ACOES_ALUNO = [
  'Visualizar as turmas em que você está matriculado.',
  'Consultar as atividades propostas e os prazos definidos pelos professores.',
  'Enviar entregas com texto e anexos armazenados de forma privada.',
  'Acompanhar o status de cada submissão e realizar ajustes quando solicitados.',
];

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
      title="Painel do Aluno"
      subtitle="Acompanhamento das suas turmas, atividades e entregas."
    >
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight text-zinc-900">
              Visão geral do perfil Aluno
            </h2>
            <Badge variant="neutral">v1.0</Badge>
          </div>
          <CardDescription>
            Funcionalidades previstas para o acompanhamento das suas entregas nesta versão.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2.5 text-sm text-zinc-600">
            {ACOES_ALUNO.map((acao) => (
              <li key={acao} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-400"
                />
                <span>{acao}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </AppShell>
  );
}
