import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ChevronRight } from 'lucide-react';
import { cn } from '../../utils/cn';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

const NAV_ITEMS = [
  { label: 'Dispatch Board', path: '/dispatch-board', sub: 'Split map + trip builder' },
  { label: 'Dashboard', path: '/dashboard', sub: 'KPIs & SignalR feed' },
  { label: 'Jobs Management', path: '/jobs', sub: 'High-density data table' },
  { label: 'Driver Portal', path: '/driver', sub: 'Mobile preview' },
  { label: 'Login Preview', path: '/login', sub: 'Split-screen auth' },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  const handleSelect = (path: string) => {
    onClose();
    navigate(path);
  };

  const filteredViews = NAV_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(query.toLowerCase())
  );

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg shadow-[var(--neu-raised)] rounded-xl overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="p-3 border-b border-[var(--border-hairline)] flex items-center gap-2.5">
          <div className="neu-inset rounded-lg px-3 py-2 flex items-center gap-2.5 w-full">
            <Search className="w-4 h-4 text-[var(--color-accent)]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to view or search Job ID..."
              className="w-full bg-transparent text-sm outline-none text-[var(--text-main)]"
              onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                if (e.key === 'Escape') onClose();
              }}
            />
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded shadow-[var(--neu-raised-sm)]">ESC</kbd>
          </div>
        </div>
        <div className="max-h-72 overflow-y-auto p-2 space-y-1">
          {filteredViews.map((item) => (
            <button
              key={item.path}
              onClick={() => handleSelect(item.path)}
              className={cn(
                'w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between hover:bg-[#FF4D00]/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]',
              )}
            >
              <div className="flex-1">
                <div className="font-medium text-[var(--text-main)]">{item.label}</div>
                <div className="text-[11px] text-[var(--text-muted)]">{item.sub}</div>
              </div>
              <ChevronRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
            </button>
          ))}
          {filteredViews.length === 0 && query.length > 0 && (
            <div className="px-3 py-2 text-[11px] text-[var(--text-muted)] italic">
              No matches found
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
