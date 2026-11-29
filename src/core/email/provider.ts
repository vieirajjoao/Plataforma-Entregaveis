import { DomainError } from '@/src/core/auth';
import type { EmailMensagem, EmailResultado } from './types';

export async function enviarEmail(mensagem: EmailMensagem): Promise<EmailResultado> {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.EMAIL_FROM?.trim();

    if (!apiKey || !from) {
        if (process.env.NODE_ENV === 'production') {
            throw new DomainError(
                'Provedor de e-mail não configurado em produção.',
                'EMAIL_CONFIG_ERROR',
                500
            );
        }

        // Fallback seguro em dev: registra apenas destinatário e assunto (nunca corpo/links sensíveis).
        console.info(`[email:dev] Para: ${mensagem.to} | Assunto: ${mensagem.subject}`);
        return { id: 'dev-console', provider: 'console' };
    }

    const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from,
            to: [mensagem.to],
            subject: mensagem.subject,
            html: mensagem.html,
            text: mensagem.text,
        }),
    });

    if (!response.ok) {
        const detalhe = await response.text().catch(() => '');
        throw new DomainError(
            `Falha ao enviar e-mail transacional (${response.status}): ${detalhe || 'erro desconhecido'}`,
            'EMAIL_PROVIDER_ERROR',
            502
        );
    }

    const payload = (await response.json()) as { id?: string };
    return {
        id: payload.id ?? 'resend-sent',
        provider: 'resend',
    };
}