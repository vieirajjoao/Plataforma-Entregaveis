import { NextResponse } from 'next/server';
import { lerJsonBody, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { criarProfessor, listarProfessores } from '@/src/modules/usuarios/service';

export const GET = withApiHandler(async () => {
  const actor = await obterSessionActor();
  const professores = await listarProfessores(actor);

  return NextResponse.json({ data: professores }, { status: 200 });
});

export const POST = withApiHandler(async (request) => {
  const actor = await obterSessionActor();
  const body = await lerJsonBody(request);
  const resultado = await criarProfessor(actor, body);

  return NextResponse.json({ data: resultado }, { status: 201 });
});
