import type { HTMLAttributes } from 'react';

export function Card({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={[
                'rounded-xl border border-zinc-200 bg-white shadow-xs',
                className,
            ]
                .filter(Boolean)
                .join(' ')}
            {...props}
        />
    );
}

export function CardHeader({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={['space-y-1 border-b border-zinc-100 px-6 py-5', className]
                .filter(Boolean)
                .join(' ')}
            {...props}
        />
    );
}

export interface CardTitleProps extends HTMLAttributes<HTMLHeadingElement> {
    as?: 'h1' | 'h2' | 'h3';
}

export function CardTitle({
    as: Tag = 'h1',
    className = '',
    ...props
}: CardTitleProps) {
    return (
        <Tag
            className={['text-lg font-semibold tracking-tight text-zinc-900', className]
                .filter(Boolean)
                .join(' ')}
            {...props}
        />
    );
}

export function CardDescription({ className = '', ...props }: HTMLAttributes<HTMLParagraphElement>) {
    return (
        <p
            className={['text-sm text-zinc-500', className].filter(Boolean).join(' ')}
            {...props}
        />
    );
}

export function CardContent({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={['px-6 py-5', className].filter(Boolean).join(' ')} {...props} />
    );
}

export function CardFooter({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={['border-t border-zinc-100 px-6 py-4', className]
                .filter(Boolean)
                .join(' ')}
            {...props}
        />
    );
}