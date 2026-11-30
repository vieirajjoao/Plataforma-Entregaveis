import type { SessionActor } from '@/src/core/auth';

type Role = SessionActor['role'];

export type ProxyDecision =
    | { tipo: 'permitir' }
    | { tipo: 'redirecionar'; destino: string };

const ROTA_INICIAL_POR_ROLE: Record<Role, string> = {
    admin: '/admin',
    professor: '/professor',
    aluno: '/aluno',
};

const PREFIXO_POR_ROLE: Array<{ prefixo: string; rolesPermitidas: ReadonlyArray<Role> }> = [
    { prefixo: '/admin', rolesPermitidas: ['admin'] },
    { prefixo: '/professor', rolesPermitidas: ['professor', 'admin'] },
    { prefixo: '/aluno', rolesPermitidas: ['aluno'] },
];

const ROTAS_AUTENTICACAO_V1 = ['/entrar', '/recuperar-senha'];

function casaPrefixo(pathname: string, prefixo: string): boolean {
    return pathname === prefixo || pathname.startsWith(`${prefixo}/`);
}

export function obterRotaInicialPorRole(role: Role): string {
    return ROTA_INICIAL_POR_ROLE[role];
}

export function rotaExigeVerificacaoV1(pathname: string): boolean {
    if (pathname.startsWith('/api/')) return false;

    return (
        casaPrefixo(pathname, '/trocar-senha') ||
        ROTAS_AUTENTICACAO_V1.some((rota) => casaPrefixo(pathname, rota)) ||
        PREFIXO_POR_ROLE.some(({ prefixo }) => casaPrefixo(pathname, prefixo))
    );
}

export function decidirAcessoRotaV1(
    pathname: string,
    actor: SessionActor | null
): ProxyDecision {
    if (pathname.startsWith('/api/')) {
        return { tipo: 'permitir' };
    }

    const ehRotaTrocaSenha = casaPrefixo(pathname, '/trocar-senha');
    const ehRotaAuthPublica = ROTAS_AUTENTICACAO_V1.some((rota) => casaPrefixo(pathname, rota));
    const regraPainel = PREFIXO_POR_ROLE.find(({ prefixo }) => casaPrefixo(pathname, prefixo));

    // Rotas públicas ou legadas do MVP não são interceptadas pelas regras v1.0.
    if (!ehRotaTrocaSenha && !ehRotaAuthPublica && !regraPainel) {
        return { tipo: 'permitir' };
    }

    // Sem sessão ou usuário inativo: bloqueia painéis e troca de senha.
    if (!actor || !actor.ativo) {
        if (ehRotaAuthPublica) {
            return { tipo: 'permitir' };
        }
        return { tipo: 'redirecionar', destino: '/entrar' };
    }

    // Primeiro acesso obrigatório: força ida para /trocar-senha a partir de qualquer rota v1.
    if (actor.precisaTrocarSenha) {
        if (ehRotaTrocaSenha) {
            return { tipo: 'permitir' };
        }
        return { tipo: 'redirecionar', destino: '/trocar-senha' };
    }

    // Já trocou a senha: não fica preso em /trocar-senha nem em /entrar.
    if (ehRotaTrocaSenha || ehRotaAuthPublica) {
        return { tipo: 'redirecionar', destino: obterRotaInicialPorRole(actor.role) };
    }

    // Verifica se o perfil pode acessar o painel solicitado.
    if (regraPainel && !regraPainel.rolesPermitidas.includes(actor.role)) {
        return { tipo: 'redirecionar', destino: obterRotaInicialPorRole(actor.role) };
    }

    return { tipo: 'permitir' };
}