import { NextResponse } from 'next/server';
import { withApiHandler } from '@/src/lib/http';
import { createSupabaseServerClient } from '@/src/lib/session';

export const POST = withApiHandler(async () => {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();

  return NextResponse.json({ data: { ok: true } }, { status: 200 });
});