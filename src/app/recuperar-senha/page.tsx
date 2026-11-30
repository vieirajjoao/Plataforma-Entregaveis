import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/src/components/layout/AuthShell';
import { RecuperarSenhaForm } from './RecuperarSenhaForm';

export const metadata: Metadata = {
  title: 'Recuperar senha | Plataforma de Entregáveis',
  description: 'Solicite um link para redefinir sua senha de acesso.',
};

export default function RecuperarSenhaPage() {
  return (
    <AuthShell
      title="Recuperar senha"
      description="Informe seu e-mail cadastrado para receber um link de redefinição."
      footer={
        <div className="text-center">
          <Link
            href="/entrar"
            className="text-sm font-medium text-zinc-600 underline-offset-4 transition-colors hover:text-zinc-900 hover:underline"
          >
            Voltar para a tela de entrada
          </Link>
        </div>
      }
    >
      <RecuperarSenhaForm />
    </AuthShell>
  );
}
