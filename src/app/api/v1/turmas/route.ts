import { NextResponse } from 'next/server';
import { lerJsonBody, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { criarTurma, listarTurmasVisiveis } from '@/src/modules/turmas/service';

export const GET = withApiHandler(async () => {
  const actor = await obterSessionActor();
  const turmas = await listarTurmasVisiveis(actor);

  return NextResponse.json({ data: turmas }, { status: 200 });
});

export const POST = withApiHandler(async (request) => {
  const actor = await obterSessionActor();
  const body = await lerJsonBody(request);
  const turma = await criarTurma(actor, body);

  return NextResponse.json({ data: turma }, { status: 201 });
});