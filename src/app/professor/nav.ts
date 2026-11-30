import type { SessionActor } from '@/src/core/auth';
import type { AppShellNavItem } from '@/src/components/layout/AppShell';

export function obterNavItemsDocente(role: SessionActor['role']): AppShellNavItem[] {
  if (role === 'admin') {
    return [
      { label: 'Administração', href: '/admin' },
      { label: 'Painel docente', href: '/professor', active: true },
    ];
  }

  return [{ label: 'Minhas turmas', href: '/professor', active: true }];
}
