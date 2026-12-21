import React from 'react';
import { cn } from '../../utils/cn';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'success';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading = false, disabled, children, ...props }, ref) => {
    const base =
      'inline-flex items-center justify-center font-medium rounded-lg transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] disabled:opacity-50 disabled:pointer-events-none select-none cursor-pointer active:translate-y-[0.5px] min-h-[44px] border border-transparent';

    const variants = {
      primary:
        'bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)] focus-visible:ring-[var(--color-accent)]',
      secondary:
        'bg-[var(--bg-elevated)] hover:bg-[var(--border-hairline)] text-[var(--text-main)] border border-[var(--border-hairline)] shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)] focus-visible:ring-[var(--color-accent)]',
      outline:
        'border border-[var(--border-hairline)] bg-transparent hover:bg-[var(--border-hairline)] text-[var(--text-main)] shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)] focus-visible:ring-[var(--color-accent)]',
      danger:
        'bg-[var(--color-danger)] hover:bg-[var(--color-danger)]/90 text-white shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)] focus-visible:ring-[var(--color-danger)]',
      success:
        'bg-[var(--color-success)] hover:bg-[var(--color-success)]/90 text-white shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)] focus-visible:ring-[var(--color-success)]',
      ghost:
        'bg-transparent hover:bg-[var(--bg-elevated)] text-[var(--text-main)] shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)] focus-visible:ring-[var(--color-accent)]',
    };

    const sizes = {
      sm: 'h-8 px-2.5 text-xs gap-1.5',
      md: 'h-10 px-3.5 text-sm gap-2',
      lg: 'h-14 px-5 text-sm font-semibold gap-2.5',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(base, variants[variant], sizes[size], className)}
        {...props}
      >
        {isLoading && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
