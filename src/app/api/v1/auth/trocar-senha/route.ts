import { NextResponse } from 'next/server';
import { lerJsonBody, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { trocarPropriaSenha } from '@/src/modules/usuarios/service';

export const POST = withApiHandler(async (request) => {
  const actor = await obterSessionActor();
  const body = await lerJsonBody(request);
  const resultado = await trocarPropriaSenha(actor, body);

  return NextResponse.json({ data: resultado }, { status: 200 });
});
