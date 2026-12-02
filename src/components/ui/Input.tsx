import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  endAdornment?: ReactNode;
}

export function Input({
  label,
  hint,
  error,
  endAdornment,
  id,
  className = '',
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium text-zinc-800">
        {label}
      </label>

      <div className="relative">
        <input
          id={inputId}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={[
            'block h-10 w-full rounded-lg border bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/15',
            error
              ? 'border-red-400 focus-visible:border-red-500 focus-visible:ring-red-500/15'
              : 'border-zinc-300 focus-visible:border-zinc-900',
            'disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-500',
            endAdornment ? 'pr-20' : '',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...props}
        />

        {endAdornment && (
          <div className="absolute inset-y-0 right-1.5 flex items-center">{endAdornment}</div>
        )}
      </div>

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