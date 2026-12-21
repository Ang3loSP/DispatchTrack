import React, { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { dashboardApi, jobsApi, driversApi } from '../api/endpoints';
import { Card, CardTitle } from '../components/ui/Card';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Clock, Truck, CheckCircle2, UserX, ArrowRight, Plus, MapPin } from 'lucide-react';
import type { Job } from '../types';
import { getSignalR } from '../services/signalr';
import { cn } from '../utils/cn';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: summary, isLoading: isLoadingSummary, dataUpdatedAt } = useQuery({
    queryKey: ['dashboardSummary'],
    queryFn: dashboardApi.getSummary,
    refetchInterval: false,
  });

  const { data: recentJobs, isLoading: isLoadingJobs } = useQuery({
    queryKey: ['recentJobs'],
    queryFn: () => jobsApi.getJobs({ page: 1, pageSize: 6 }),
  });

  const { data: drivers } = useQuery({
    queryKey: ['drivers'],
    queryFn: driversApi.getDrivers,
  });

  useEffect(() => {
    const signalR = getSignalR();
    if (!signalR) return;

    const setupSignalR = async () => {
      await signalR.startJobHub(
        (_jobId: number, _status: string) => {
          queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
          queryClient.invalidateQueries({ queryKey: ['recentJobs'] });
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
          queryClient.invalidateQueries({ queryKey: ['recentJobs'] });
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
          queryClient.invalidateQueries({ queryKey: ['recentJobs'] });
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
        }
      );

      await signalR.joinDispatcherGroup();
    };

    setupSignalR();

    return () => {
      signalR.leaveDispatcherGroup();
    };
  }, [queryClient]);

  const pendingCount = summary?.jobsByStatus?.['Pending'] ?? 0;
  const deliveredTodayCount = summary?.jobsCreatedToday ?? 0;
  const totalDrivers = summary?.totalDrivers ?? 0;

  const statTiles = [
    {
      title: 'Total Jobs',
      value: summary?.totalJobs ?? 0,
      icon: MapPin,
      color: 'text-[var(--text-main)]',
      delta: 'Live',
      action: () => navigate('/jobs'),
    },
    {
      title: 'Pending Queue',
      value: pendingCount,
      icon: Clock,
      color: 'text-[var(--text-muted)]',
      delta: pendingCount > 0 ? 'SLA Risk' : 'Clear',
      action: () => navigate('/jobs?status=Pending'),
    },
    {
      title: 'Active Drivers',
      value: summary?.driversByStatus?.['Available'] ?? 0,
      icon: Truck,
      color: 'text-[var(--color-info)]',
      delta: `/ ${totalDrivers}`,
      action: () => navigate('/users'),
    },
    {
      title: 'Delivered Today',
      value: deliveredTodayCount,
      icon: CheckCircle2,
      color: 'text-[var(--color-success)]',
      delta: '94.2%',
      action: () => navigate('/jobs'),
    },
    {
      title: 'Failed',
      value: summary?.jobsByStatus?.['Failed'] ?? 0,
      icon: UserX,
      color: 'text-[var(--color-danger)]',
      delta: 'Needs retry',
      action: () => navigate('/jobs?status=Failed'),
    },
    {
      title: 'Active Drivers',
      icon: Truck,
      color: 'text-[var(--color-info)]',
      delta: `/ ${totalDrivers}`,
      action: () => navigate('/users'),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[var(--text-main)] leading-none">
            Operations Overview
          </h2>
          <p className="text-[10px] text-[var(--text-muted)] mt-0.5 leading-none">
            Real-time fleet activity, unassigned queues, and job metrics
          </p>
        </div>
        <Button
          onClick={() => navigate('/jobs?create=true')}
          size="sm"
          className="self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5 mr-1.5" />
          Create Job
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
        {statTiles.map((tile, i) => {
          const Icon = tile.icon;
          return (
            <Card
              key={i}
              onClick={tile.action}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  tile.action();
                }
              }}
              tabIndex={0}
              role="button"
              interactive
              raised
              className="cursor-pointer p-3 transition-all hover:border-[var(--color-accent)]/30"
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                {tile.title}
              </div>
              <div className="flex items-baseline justify-between mb-1">
                {isLoadingSummary ? (
                  <Skeleton variant="stat-tile" className="h-5 w-12" />
                ) : (
                  <span className="font-mono text-xl font-bold tabular-nums text-[var(--text-main)] leading-none">
                    {tile.value}
                  </span>
                )}
                <span className="font-mono text-[9px] text-[var(--text-muted)] tabular-nums leading-none">
                  {tile.delta}
                </span>
              </div>
              <div className="flex items-center justify-end mt-1.5">
                <Icon className={`h-3.5 w-3.5 ${tile.color} opacity-60`} />
              </div>
            </Card>
          );
        })}
      </div>

      {dataUpdatedAt && (
        <p className="text-[9px] text-[var(--text-muted)] font-mono tabular-nums">
          Last updated {new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
        </p>
      )}

      {/* 2-Column Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Live Fleet Status */}
        <div className="lg:col-span-7 flex flex-col h-full">
          <Card raised className="h-full flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-[var(--color-accent)]" />
                <h3 className="text-sm font-semibold text-[var(--text-main)] leading-none">Live Fleet Status</h3>
              </div>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">{totalDrivers} units</span>
            </div>
            <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {!drivers || drivers.length === 0 ? (
                <div className="col-span-2 p-6">
                  <EmptyState message="No drivers registered." className="p-4" />
                </div>
              ) : (
                drivers.slice(0, 6).map((driver) => (
                  <div
                    key={driver.id}
                    className={cn(
                      'rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/50 p-2.5 shadow-[var(--neu-raised-sm)] transition-all hover:border-[var(--color-accent)]/30',
                      driver.currentStatus === 'Available' && 'border-[var(--color-success)]/30',
                      driver.currentStatus === 'OnRoute' && 'border-[var(--color-warning)]/30',
                      driver.currentStatus === 'Offline' && 'border-[var(--color-danger)]/30'
                    )}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-[var(--text-main)]">{driver.fullName}</span>
                      <StatusBadge status={driver.currentStatus} size="sm" />
                    </div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)] mb-2 tabular-nums">
                      {driver.vehicleReg}
                    </div>
                    <div className="neu-inset h-1.5 w-full rounded-full overflow-hidden p-[0.5px] mb-1">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: driver.currentStatus === 'OnRoute' ? '72%' : driver.currentStatus === 'Available' ? '35%' : '0%',
                          backgroundColor:
                            driver.currentStatus === 'OnRoute'
                              ? 'var(--color-warning)'
                              : driver.currentStatus === 'Available'
                              ? 'var(--color-success)'
                              : 'var(--border-hairline)',
                        }}
                      />
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] truncate font-mono tabular-nums">
                      {driver.currentStatus === 'Available' ? 'Depot Staging' : driver.currentStatus === 'Offline' ? 'Paused — Issue Log' : 'En Route'}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* Real-Time Activity Feed */}
        <div className="lg:col-span-5 flex flex-col h-full">
          <Card raised className="h-full flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[var(--color-success)] animate-ping" />
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[var(--color-success)]"></span>
                  <h3 className="text-sm font-semibold text-[var(--text-main)] leading-none">SignalR Activity Feed</h3>
                </span>
              </div>
              <span className="font-mono text-[10px] text-[var(--color-success)]">● streaming</span>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {isLoadingSummary ? (
                <div className="space-y-3">
                  <Skeleton variant="table-row" className="h-8" />
                  <Skeleton variant="table-row" className="h-8" />
                  <Skeleton variant="table-row" className="h-8" />
                </div>
              ) : (
                <>
                  <div className="flex items-start gap-2 text-xs mb-2">
                    <span className="w-2 h-2 rounded-full bg-[var(--color-info)] mt-1 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="leading-snug text-[var(--text-main)]">System initialized — all hubs connected</div>
                      <div className="font-mono text-[9px] text-[var(--text-muted)] mt-0.5 tabular-nums">Just now</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 text-xs">
                    <span className="w-2 h-2 rounded-full bg-[var(--color-success)] mt-1 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="leading-snug text-[var(--text-main)]">Dashboard KPIs refreshed from cache</div>
                      <div className="font-mono text-[9px] text-[var(--text-muted)] mt-0.5 tabular-nums">14:02</div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Recent Jobs Table (full width below) */}
      <div className="mt-4">
        <Card raised className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)]">
            <div>
              <CardTitle>Active Jobs Feed</CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Latest job updates and routing status
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/jobs')}
              className="text-xs gap-1"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          {isLoadingJobs ? (
            <div className="p-5 space-y-3">
              <Skeleton variant="table-row" />
              <Skeleton variant="table-row" />
              <Skeleton variant="table-row" />
            </div>
          ) : !recentJobs?.items || recentJobs.items.length === 0 ? (
            <div className="p-8">
              <EmptyState message="No recent jobs created." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="px-5 py-2.5">ID</th>
                    <th className="px-5 py-2.5">Status</th>
                    <th className="px-5 py-2.5">Route</th>
                    <th className="px-5 py-2.5">Assigned Driver</th>
                    <th className="px-5 py-2.5 text-right">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {recentJobs.items.map((job: Job) => (
                    <tr
                      key={job.id}
                      onClick={() => navigate(`/jobs?jobId=${job.id}`)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(`/jobs?jobId=${job.id}`);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`View details for Job #${job.id}`}
                      className="hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-inset"
                    >
                      <td className="px-5 py-3 font-semibold text-[var(--text-main)] tabular-nums">
                        #{job.id}
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge status={job.status} size="sm" />
                      </td>
                      <td className="px-5 py-3 max-w-xs truncate text-[var(--text-main)]">
                        <span className="font-medium">{job.pickupAddress}</span>
                        <span className="text-[var(--text-muted)] mx-1">→</span>
                        <span className="text-[var(--text-muted)]">{job.dropoffAddress}</span>
                      </td>
                      <td className="px-5 py-3 text-[var(--text-muted)]">
                        {job.assignedDriver ? (
                          <span className="text-[var(--text-main)] font-medium">{job.assignedDriver.fullName}</span>
                        ) : (
                          <span className="italic text-[var(--text-muted)]">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right text-[var(--text-muted)] tabular-nums">
                        {new Date(job.updatedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
