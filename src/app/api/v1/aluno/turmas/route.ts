import { NextResponse } from 'next/server';
import { withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { listarMinhasTurmas } from '@/src/modules/matriculas/service';

export const GET = withApiHandler(async () => {
  const actor = await obterSessionActor();
  const turmas = await listarMinhasTurmas(actor);

  return NextResponse.json({ data: turmas }, { status: 200 });
});
