import { useId, type SelectHTMLAttributes } from 'react';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  hint?: string;
  error?: string;
}

export function Select({
  label,
  hint,
  error,
  id,
  className = '',
  children,
  ...props
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const hintId = hint ? `${selectId}-hint` : undefined;
  const errorId = error ? `${selectId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={selectId} className="block text-sm font-medium text-zinc-800">
        {label}
      </label>

      <select
        id={selectId}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={[
          'block h-10 w-full rounded-lg border bg-white px-3 text-sm text-zinc-900 transition-colors',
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
      >
        {children}
      </select>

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