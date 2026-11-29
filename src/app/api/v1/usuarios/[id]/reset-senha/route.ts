import { NextResponse } from 'next/server';
import { type RouteContext, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { resetarSenhaUsuario } from '@/src/modules/usuarios/service';

export const POST = withApiHandler(
  async (_request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const resultado = await resetarSenhaUsuario(actor, { usuarioId: id });

    return NextResponse.json({ data: resultado }, { status: 200 });
  }
);
