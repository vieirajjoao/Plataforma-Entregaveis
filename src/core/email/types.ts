export interface EmailMensagem {
    to: string;
    subject: string;
    html: string;
    text: string;
}

export interface EmailResultado {
    id: string;
    provider: 'resend' | 'console';
}