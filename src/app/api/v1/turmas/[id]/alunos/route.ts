import { NextResponse } from 'next/server';
import { lerJsonBody, type RouteContext, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { listarAlunosPorTurma, matricularAluno } from '@/src/modules/matriculas/service';

export const GET = withApiHandler(
  async (_request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const alunos = await listarAlunosPorTurma(actor, id);

    return NextResponse.json({ data: alunos }, { status: 200 });
  }
);

export const POST = withApiHandler(
  async (request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const body = await lerJsonBody(request);
    const bodyObj =
      typeof body === 'object' && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};
    const matricula = await matricularAluno(actor, { ...bodyObj, turmaId: id });

    return NextResponse.json({ data: matricula }, { status: 201 });
  }
);
