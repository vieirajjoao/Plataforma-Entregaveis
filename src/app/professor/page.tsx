import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppShell } from '@/src/components/layout/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader } from '@/src/components/ui';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';

export const metadata: Metadata = {
  title: 'Painel do Professor | Plataforma de Entregáveis',
  description: 'Área docente para gestão de turmas, atividades e entregas.',
};

const ACOES_PROFESSOR = [
  'Criar e gerenciar turmas sob sua titularidade ou atuação como substituto.',
  'Cadastrar alunos, realizar matrículas e gerar senhas temporárias de acesso.',
  'Publicar atividades com prazos e instruções para cada turma.',
  'Acompanhar entregas, registrar recebimento, solicitar ajustes e aprovar submissões.',
];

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
      title="Painel do Professor"
      subtitle="Gestão de turmas, atividades semanais e acompanhamento de entregas."
    >
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight text-zinc-900">
              Visão geral do perfil Professor
            </h2>
            <Badge variant="neutral">v1.0</Badge>
          </div>
          <CardDescription>
            Funcionalidades previstas para o fluxo docente nesta versão.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2.5 text-sm text-zinc-600">
            {ACOES_PROFESSOR.map((acao) => (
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
