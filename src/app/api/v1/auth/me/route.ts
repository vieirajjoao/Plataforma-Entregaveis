import { NextResponse } from 'next/server';
import { exigirAutenticacao } from '@/src/core/auth';
import { withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';

export const GET = withApiHandler(async () => {
    const actor = exigirAutenticacao(await obterSessionActor(), {
        permitirTrocaSenhaPendente: true,
    });

    return NextResponse.json({ data: actor }, { status: 200 });
});