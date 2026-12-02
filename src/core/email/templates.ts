import type { EmailMensagem } from './types';

export function escaparHtml(valor: string): string {
    return valor
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function montarEmailRecuperacaoSenha(params: {
    to: string;
    nome: string;
    linkRecuperacao: string;
}): EmailMensagem {
    const nomeSeguro = escaparHtml(params.nome);
    const linkSeguro = escaparHtml(params.linkRecuperacao);

    return {
        to: params.to,
        subject: 'Redefinição de senha — Plataforma de Entregáveis',
        text: `Olá, ${params.nome}.\n\nUse o link abaixo para redefinir sua senha:\n${params.linkRecuperacao}\n\nSe você não solicitou esta alteração, ignore este e-mail.`,
        html: `<p>Olá, <strong>${nomeSeguro}</strong>.</p><p>Use o link abaixo para redefinir sua senha:</p><p><a href="${linkSeguro}">Redefinir senha</a></p><p>Se você não solicitou esta alteração, ignore este e-mail.</p>`,
    };
}