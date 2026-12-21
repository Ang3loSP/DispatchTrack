import React from 'react';
import type { JobStatus, DriverStatus, JobPriority } from '../../types';
import { cn } from '../../utils/cn';

interface StatusBadgeProps {
  status: JobStatus | DriverStatus | JobPriority | string;
  size?: 'sm' | 'md';
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md', className }) => {
  const getStyle = () => {
    switch (status) {
      case 'Pending':
        return {
          container: 'bg-[var(--border-hairline)]/30 text-[var(--text-muted)] border border-[var(--border-hairline)]/50',
          dot: 'bg-[var(--text-muted)]',
        };
      case 'Assigned':
        return {
          container: 'bg-[var(--color-info)]/10 text-[var(--color-info)] border border-[var(--color-info)]/30',
          dot: 'bg-[var(--color-info)]',
        };
      case 'InTransit':
        return {
          container: 'bg-[var(--color-warning)]/10 text-[var(--color-warning)] border border-[var(--color-warning)]/30',
          dot: 'bg-[var(--color-warning)]',
        };
      case 'Delivered':
        return {
          container: 'bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/30',
          dot: 'bg-[var(--color-success)]',
        };
      case 'Failed':
        return {
          container: 'bg-[var(--color-danger)]/10 text-[var(--color-danger)] border border-[var(--color-danger)]/30',
          dot: 'bg-[var(--color-danger)]',
        };

      case 'Available':
        return {
          container: 'bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/30',
          dot: 'bg-[var(--color-success)]',
        };
      case 'OnRoute':
        return {
          container: 'bg-[var(--color-warning)]/10 text-[var(--color-warning)] border border-[var(--color-warning)]/30',
          dot: 'bg-[var(--color-warning)]',
        };
      case 'Offline':
        return {
          container: 'bg-[var(--border-hairline)]/30 text-[var(--text-muted)] border border-[var(--border-hairline)]/50',
          dot: 'bg-[var(--text-muted)]',
        };

      case 'High':
        return {
          container: 'bg-[var(--color-warning)]/10 text-[var(--color-warning)] border border-[var(--color-warning)]/30',
          dot: 'bg-[var(--color-warning)]',
        };
      default:
        return {
          container: 'bg-[var(--border-hairline)]/30 text-[var(--text-muted)] border border-[var(--border-hairline)]/50',
          dot: 'bg-[var(--text-muted)]',
        };
    }
  };

  const style = getStyle();

  return (
    <span
      className={cn(
        'inline-flex items-center font-medium rounded-full border transition-colors',
        size === 'sm' ? 'px-2 py-0.5 text-xs gap-1.5' : 'px-2.5 py-1 text-xs gap-2',
        style.container,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', style.dot)} />
      <span>{status === 'InTransit' ? 'In Transit' : status === 'OnRoute' ? 'On Route' : status}</span>
    </span>
  );
};
