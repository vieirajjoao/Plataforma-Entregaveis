import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppShell } from '@/src/components/layout/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader } from '@/src/components/ui';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';

export const metadata: Metadata = {
  title: 'Painel da Coordenação | Plataforma de Entregáveis',
  description: 'Área administrativa da Plataforma de Entregáveis.',
};

const ACOES_ADMIN = [
  'Cadastrar e gerenciar contas de professores e alunos.',
  'Emitir senhas temporárias e controlar a ativação ou desativação de acessos.',
  'Acompanhar turmas, titularidade docente e delegações de professores substitutos.',
  'Consultar registros de auditoria das ações administrativas da escola.',
];

export default async function AdminPage() {
  const actor = await obterSessionActor();

  if (!actor || !actor.ativo) {
    redirect('/entrar');
  }

  if (actor.precisaTrocarSenha) {
    redirect('/trocar-senha');
  }

  if (actor.role !== 'admin') {
    redirect(obterRotaInicialPorRole(actor.role));
  }

  return (
    <AppShell
      actor={actor}
      title="Painel da Coordenação"
      subtitle="Administração geral da plataforma e gestão de acessos."
    >
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight text-zinc-900">
              Visão geral do perfil Administrador
            </h2>
            <Badge variant="neutral">v1.0</Badge>
          </div>
          <CardDescription>
            Funcionalidades previstas para a área administrativa nesta versão.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2.5 text-sm text-zinc-600">
            {ACOES_ADMIN.map((acao) => (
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
