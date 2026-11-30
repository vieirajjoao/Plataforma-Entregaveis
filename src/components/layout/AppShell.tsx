import type { ReactNode } from 'react';
import Link from 'next/link';
import type { SessionActor } from '@/src/core/auth';
import { Badge } from '@/src/components/ui';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { LogoutButton } from './LogoutButton';

export interface AppShellProps {
  actor: SessionActor;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

const ROLE_LABELS: Record<SessionActor['role'], string> = {
  admin: 'Administrador',
  professor: 'Professor',
  aluno: 'Aluno',
};

export function AppShell({ actor, title, subtitle, children }: AppShellProps) {
  const homeHref = obterRotaInicialPorRole(actor.role);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="sticky top-0 z-10 h-14 border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href={homeHref}
            className="truncate text-sm font-semibold tracking-tight text-zinc-900 transition-colors hover:text-zinc-600"
          >
            Plataforma de Entregáveis
          </Link>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <span
              className="max-w-32 truncate text-sm text-zinc-600 sm:max-w-56"
              title={actor.nome}
            >
              {actor.nome}
            </span>
            <Badge variant="neutral">{ROLE_LABELS[actor.role]}</Badge>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="min-h-[calc(100vh-3.5rem)] bg-zinc-50">
        <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-900">{title}</h1>
            {subtitle && <p className="text-sm text-zinc-600">{subtitle}</p>}
          </div>

          {children}
        </div>
      </main>
    </div>
  );
}
