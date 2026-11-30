import { redirect } from 'next/navigation';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { obterSessionActor } from '@/src/lib/session';

export default async function HomePage() {
  const actor = await obterSessionActor();

  if (!actor || !actor.ativo) {
    redirect('/entrar');
  }

  if (actor.precisaTrocarSenha) {
    redirect('/trocar-senha');
  }

  redirect(obterRotaInicialPorRole(actor.role));
}
