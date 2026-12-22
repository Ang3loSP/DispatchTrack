import React, { useState, useEffect, useCallback } from 'react';
import * as SignalR from '@microsoft/signalr';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Truck,
  Users,
  LogOut,
  Sun,
  Moon,
  RotateCcw,
  Package,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Search,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { demoApi } from '../../api/endpoints';
import { getSignalR } from '../../services/signalr';
import { cn } from '../../utils/cn';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { CommandPalette } from '../ui/CommandPalette';

interface ShellProps {
  children: React.ReactNode;
}

export const Shell: React.FC<ShellProps> = ({ children }) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showCmdPalette, setShowCmdPalette] = useState(false);
  const isMac = typeof navigator !== 'undefined' ? /Mac/i.test(navigator.platform) : false;

  const signalR = getSignalR();
  const connectionState = useCallback(() => {
    if (!signalR) return 'Offline';
    const state = signalR.jobHubState;
    if (state === SignalR.HubConnectionState.Connected) return 'Live';
    if (state === SignalR.HubConnectionState.Reconnecting) return 'Reconnecting';
    return 'Offline';
  }, [signalR]);

  const handleCmdK = useCallback((e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      setShowCmdPalette(!showCmdPalette);
    }
    if (e.key === 'Escape' && showCmdPalette) {
      setShowCmdPalette(false);
    }
  }, [showCmdPalette]);

  useEffect(() => {
    window.addEventListener('keydown', handleCmdK);
    return () => window.removeEventListener('keydown', handleCmdK);
  }, [handleCmdK]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleDemoReset = async () => {
    setIsResetting(true);
    try {
      await demoApi.resetDemo();
      window.location.reload();
    } catch (err) {
      alert('Failed to reset demo data.');
      console.error(err);
    } finally {
      setIsResetting(false);
      setShowResetConfirm(false);
    }
  };

  const navItems = [
    {
      label: 'Dashboard',
      path: '/dashboard',
      icon: LayoutDashboard,
      roles: ['Admin', 'Dispatcher'],
    },
    {
      label: 'Dispatch Board',
      path: '/dispatch-board',
      icon: MapPin,
      roles: ['Admin', 'Dispatcher'],
    },
    {
      label: 'Jobs',
      path: '/jobs',
      icon: Package,
      roles: ['Admin', 'Dispatcher'],
    },
    {
      label: 'Driver',
      path: '/driver',
      icon: Truck,
      roles: ['Driver', 'Admin'],
    },
    {
      label: 'Team',
      path: '/users',
      icon: Users,
      roles: ['Admin'],
    },
  ].filter((item) => user && item.roles.includes(user.role));

  const getPageTitle = () => {
    if (location.pathname.startsWith('/dashboard')) return 'Operations Dashboard';
    if (location.pathname.startsWith('/jobs')) return 'Dispatch & Jobs Management';
    if (location.pathname.startsWith('/driver')) return 'Driver Portal';
    if (location.pathname.startsWith('/users')) return 'User & Driver Provisioning';
    return 'DispatchTrack';
  };

  const getPageSubtitle = () => {
    if (location.pathname.startsWith('/dashboard')) return 'Redis-cached KPIs, live fleet telemetry & SignalR feed';
    if (location.pathname.startsWith('/jobs')) return 'High-density lifecycle grid & quick assignment';
    if (location.pathname.startsWith('/driver')) return 'Mobile-first active stop navigation & proof of delivery';
    if (location.pathname.startsWith('/users')) return 'Provision staff accounts & driver fleet status';
    return 'Real-time delivery dispatch & logistics management';
  };

  return (
    <div className="flex min-h-screen bg-[var(--bg-page)] text-[var(--text-main)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:flex flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] transition-all duration-200 z-30 select-none shrink-0',
          isSidebarCollapsed ? 'w-16' : 'w-60'
        )}
      >
        {/* Brand / Logo */}
        <div className="flex h-14 items-center justify-between px-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--color-accent)]/15 border border-[var(--color-accent)]/30 text-[var(--color-accent)] font-bold text-xs">
              DT
            </div>
            {!isSidebarCollapsed && (
              <div className="flex flex-col leading-none">
                <span className="font-bold text-sm tracking-tight text-[var(--text-main)] leading-none">
                  DispatchTrack
                </span>
                <span className="font-mono text-[10px] tracking-wider uppercase mt-0.5 text-[var(--text-muted)] leading-none">
                  Telemetry v2
                </span>
              </div>
            )}
          </div>
          <button
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="hidden md:inline-flex rounded-xl p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-main)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
            title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isSidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 p-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }: { isActive: boolean }) =>
                  cn(
                    'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-all duration-150',
                    isActive
                      ? 'bg-[var(--color-accent)]/15 text-[var(--color-accent)] border border-[var(--color-accent)]/20 shadow-[var(--neu-pressed)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-main)] hover:border-[var(--border-hairline)]/50 border-transparent',
                    isSidebarCollapsed && 'justify-center px-1'
                  )
                }
                title={isSidebarCollapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!isSidebarCollapsed && <span>{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* System Status Panel */}
        <div className="border-t border-[var(--border-hairline)] p-3 mt-auto">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 shadow-[var(--neu-raised-sm)]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                SignalR Hubs
              </span>
              <span className={`font-mono text-[10px] ${connectionState() === 'Live' ? 'text-[var(--color-success)]' : connectionState() === 'Reconnecting' ? 'text-[var(--color-warning)]' : 'text-[var(--color-danger)]'}`}>
                {connectionState()}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                OSRM Routing
              </span>
              <span className="font-mono text-[10px] text-[var(--color-info)]">Ready</span>
            </div>
          </div>
        </div>

        {/* User Card & Logout in Sidebar */}
        <div className="border-t border-[var(--border-hairline)] p-3 mt-3">
          <div
            className={cn(
              'flex items-center gap-2.5 rounded-xl px-2 py-2',
              isSidebarCollapsed && 'justify-center px-0'
            )}
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--border-hairline)] text-xs font-semibold shrink-0 text-[var(--text-muted)] shadow-[var(--neu-raised-sm)]">
              {user?.fullName.charAt(0) || 'U'}
            </div>
            {!isSidebarCollapsed && (
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate text-[var(--text-main)]">{user?.fullName}</p>
                <p className="text-[10px] text-[var(--text-muted)] truncate">{user?.role}</p>
              </div>
            )}
          </div>
          <button
            onClick={handleLogout}
            className={cn(
              'mt-2 flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-xs text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-danger)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]',
              isSidebarCollapsed && 'justify-center px-0'
            )}
            aria-label="Log out"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!isSidebarCollapsed && <span>Log out</span>}
          </button>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex flex-1 flex-col min-w-0 relative">
        {/* Sticky Topbar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-3 sm:px-5 backdrop-blur-md shadow-[var(--neu-raised-sm)]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="md:hidden rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-main)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
              aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-menu"
            >
              {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold tracking-tight text-[var(--text-main)] leading-none">
                {getPageTitle()}
              </h1>
              <p className="text-[10px] text-[var(--text-muted)] truncate leading-none">
                {getPageSubtitle()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Cmd/Ctrl+K Search Trigger */}
            <button
              onClick={() => setShowCmdPalette(true)}
              className="hidden sm:flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--color-accent)] hover:border-[var(--color-accent)]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] shadow-[var(--neu-pressed)] active:shadow-[var(--neu-pressed)]"
              aria-label="Open command palette"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="font-medium">{isMac ? 'Cmd + K' : 'Ctrl + K'}</span>
            </button>

            {/* Live SignalR Status Pill */}
            <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-medium font-mono border ${
              connectionState() === 'Live'
                ? 'border-[var(--color-success)]/30 bg-[var(--color-success)]/10 text-[var(--color-success)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                : connectionState() === 'Reconnecting'
                ? 'border-[var(--color-warning)]/30 bg-[var(--color-warning)]/10 text-[var(--color-warning)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                : 'border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 text-[var(--color-danger)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
            }`}>
              <span className={`relative flex h-1.5 w-1.5 ${connectionState() === 'Live' ? 'animate-ping' : ''}`}>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-current"></span>
              </span>
              {connectionState()}
            </div>

            {user?.role === 'Admin' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowResetConfirm(true)}
                isLoading={isResetting}
                title="Reset demo database back to initial seed data"
                className="hidden sm:inline-flex text-xs text-[var(--text-main)] shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
                aria-label="Reset demo database"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                Reset Demo
              </Button>
            )}

            {/* Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-main)] hover:bg-[var(--border-hairline)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Role indicator badge */}
            <span className="hidden sm:inline-flex rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] shadow-[var(--neu-raised-sm)]">
              {user?.role}
            </span>
          </div>
        </header>

        {/* Mobile Dropdown Menu if toggled */}
        {isMobileMenuOpen && (
          <div id="mobile-menu" className="md:hidden border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-1 shadow-[var(--neu-raised)]" role="navigation" aria-label="Mobile navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={({ isActive }: { isActive: boolean }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-[var(--color-accent)]/15 text-[var(--color-accent)] border border-[var(--color-accent)]/20 shadow-[var(--neu-pressed)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-main)]'
                    )
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
            {user?.role === 'Admin' && (
              <button
                onClick={() => setShowResetConfirm(true)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-main)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reset Demo Data</span>
              </button>
            )}
            <button
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-danger)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)]"
            >
              <LogOut className="h-4 w-4" />
              <span>Log out</span>
            </button>
          </div>
        )}

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>

        {/* Mobile Bottom Navigation Bar */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 flex h-14 items-center justify-around border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-2 shadow-[var(--neu-raised)]" aria-label="Bottom navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }: { isActive: boolean }) =>
                  cn(
                    'flex flex-col items-center justify-center py-1 px-3 text-[10px] font-medium transition-colors',
                    isActive
                      ? 'text-[var(--color-accent)] font-semibold border-t-2 border-[var(--color-accent)] shadow-[var(--neu-pressed)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  )
                }
              >
                <Icon className="h-5 w-5 mb-0.5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Demo Reset Confirmation Modal */}
        <Modal
          isOpen={showResetConfirm}
          onClose={() => setShowResetConfirm(false)}
          title="Reset Demo Database"
          subtitle="This will wipe all data and restore the initial seed. This cannot be undone."
        >
          <div className="flex items-center justify-end gap-2 pt-4 border-t border-[var(--border-hairline)]">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowResetConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isResetting}
              onClick={handleDemoReset}
            >
              Confirm Reset
            </Button>
          </div>
        </Modal>

        {/* Command Palette */}
        <CommandPalette isOpen={showCmdPalette} onClose={() => setShowCmdPalette(false)} />
      </div>
    </div>
  );
};
