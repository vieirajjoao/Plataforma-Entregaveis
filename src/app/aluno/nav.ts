import type { AppShellNavItem } from '@/src/components/layout/AppShell';

export function obterNavItemsAluno(ativa?: 'feed' | 'turmas'): AppShellNavItem[] {
  return [
    { label: 'Feed', href: '/aluno', active: ativa === 'feed' },
    { label: 'Minhas turmas', href: '/aluno/turmas', active: ativa === 'turmas' },
  ];
}
