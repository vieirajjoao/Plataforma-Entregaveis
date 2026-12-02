import type { Metadata } from 'next';
import { AuthShell } from '@/src/components/layout/AuthShell';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = {
  title: 'Entrar | Plataforma de Entregáveis',
  description: 'Acesse sua conta na Plataforma de Entregáveis.',
};

interface EntrarPageProps {
  searchParams: Promise<{
    redefinida?: string | string[];
  }>;
}

export default async function EntrarPage({ searchParams }: EntrarPageProps) {
  const params = await searchParams;
  const senhaRedefinida = params.redefinida === '1';

  return (
    <AuthShell
      title="Entrar na plataforma"
      description="Use suas credenciais institucionais para acessar sua conta."
    >
      <LoginForm senhaRedefinida={senhaRedefinida} />
    </AuthShell>
  );
}
