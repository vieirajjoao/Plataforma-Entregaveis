import { useId, type TextareaHTMLAttributes } from 'react';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hint?: string;
  error?: string;
}

export function Textarea({
  label,
  hint,
  error,
  id,
  rows = 4,
  className = '',
  ...props
}: TextareaProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const hintId = hint ? `${textareaId}-hint` : undefined;
  const errorId = error ? `${textareaId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={textareaId} className="block text-sm font-medium text-zinc-800">
        {label}
      </label>

      <textarea
        id={textareaId}
        rows={rows}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={[
          'block w-full rounded-lg border bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/15',
          error
            ? 'border-red-400 focus-visible:border-red-500 focus-visible:ring-red-500/15'
            : 'border-zinc-300 focus-visible:border-zinc-900',
          'disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-500',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...props}
      />

      {error ? (
        <p id={errorId} role="alert" className="text-xs text-red-600">
          {error}
        </p>
      ) : (
        hint && (
          <p id={hintId} className="text-xs text-zinc-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}