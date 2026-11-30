import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { SessionActor } from '@/src/core/auth';
import { decidirAcessoRotaV1, rotaExigeVerificacaoV1 } from '@/src/lib/proxy-policy';
import { buscarUsuarioPorAuthId } from '@/src/modules/usuarios/repository';

function redirecionarComCookies(
  request: NextRequest,
  destino: string,
  origemCookies: NextResponse
): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = destino;
  const redirectResponse = NextResponse.redirect(url);

  for (const cookie of origemCookies.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }

  return redirectResponse;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Ignora internos do Next.js, favicon e rotas /api/* (que validam sessão e retornam JSON).
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/') ||
    pathname.includes('/favicon.ico')
  ) {
    return NextResponse.next();
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Fluxo v1.0 (/admin, /professor, /aluno, /trocar-senha, /entrar, /recuperar-senha)
  if (rotaExigeVerificacaoV1(pathname)) {
    const usuario = user ? await buscarUsuarioPorAuthId(user.id) : null;
    const actor: SessionActor | null = usuario
      ? {
          id: usuario.id,
          authUserId: usuario.authUserId,
          nome: usuario.nome,
          role: usuario.role,
          ativo: usuario.ativo,
          precisaTrocarSenha: usuario.precisaTrocarSenha,
        }
      : null;

    const decisao = decidirAcessoRotaV1(pathname, actor);
    if (decisao.tipo === 'redirecionar') {
      return redirecionarComCookies(request, decisao.destino, supabaseResponse);
    }

    return supabaseResponse;
  }

  // Regra legada do MVP (mantida até a remoção das telas antigas /dashboard/*)
  if (!user && pathname.startsWith('/dashboard')) {
    return redirecionarComCookies(request, '/', supabaseResponse);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};