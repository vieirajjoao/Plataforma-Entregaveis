import type { ReactNode } from 'react';
import Link from 'next/link';
import type { SessionActor } from '@/src/core/auth';
import { Badge } from '@/src/components/ui';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { LogoutButton } from './LogoutButton';

export interface AppShellNavItem {
  label: string;
  href: string;
  active?: boolean;
}

export interface AppShellProps {
  actor: SessionActor;
  title: string;
  subtitle?: string;
  homeHref?: string;
  navItems?: AppShellNavItem[];
  children: ReactNode;
}

const ROLE_LABELS: Record<SessionActor['role'], string> = {
  admin: 'Administrador',
  professor: 'Professor',
  aluno: 'Aluno',
};

export function AppShell({
  actor,
  title,
  subtitle,
  homeHref,
  navItems,
  children,
}: AppShellProps) {
  const destinoInicial = homeHref ?? obterRotaInicialPorRole(actor.role);
  const temNavegacao = Boolean(navItems && navItems.length > 0);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-5">
            <Link
              href={destinoInicial}
              className="truncate rounded text-sm font-semibold tracking-tight text-zinc-900 transition-colors hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/15"
            >
              Plataforma de Entregáveis
            </Link>

            {temNavegacao && navItems && (
              <nav aria-label="Navegação principal" className="hidden items-center gap-1 sm:flex">
                {navItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={item.active ? 'page' : undefined}
                    className={[
                      'rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors',
                      item.active
                        ? 'bg-zinc-100 text-zinc-900'
                        : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900',
                    ].join(' ')}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <span
              className="max-w-28 truncate text-sm text-zinc-600 sm:max-w-56"
              title={actor.nome}
            >
              {actor.nome}
            </span>
            <Badge variant="neutral">{ROLE_LABELS[actor.role]}</Badge>
            <LogoutButton />
          </div>
        </div>

        {temNavegacao && navItems && (
          <nav
            aria-label="Navegação principal"
            className="flex items-center gap-1 overflow-x-auto border-t border-zinc-100 px-4 py-2 sm:hidden"
          >
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? 'page' : undefined}
                className={[
                  'shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                  item.active
                    ? 'bg-zinc-100 text-zinc-900'
                    : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900',
                ].join(' ')}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}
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
