import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { jobsApi, driversApi } from '../api/endpoints';
import type { Job, JobStatus, JobPriority, CreateJobInput } from '../types';
import { cn } from '../utils/cn';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Drawer } from '../components/ui/Drawer';
import { Modal } from '../components/ui/Modal';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import {
  Plus,
  Search,
  Filter,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import axios from 'axios';
import { getSignalR } from '../services/signalr';

const STATUS_FILTERS: (JobStatus | 'All')[] = [
  'All',
  'Pending',
  'Assigned',
  'InTransit',
  'Delivered',
  'Failed',
];

export const JobsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const statusFilter = (searchParams.get('status') as JobStatus | 'All') || 'All';
  const pageParam = parseInt(searchParams.get('page') || '1', 10);
  const selectedJobIdParam = searchParams.get('jobId');
  const isCreateOpenParam = searchParams.get('create') === 'true';

  const selectedJobId = selectedJobIdParam ? parseInt(selectedJobIdParam, 10) : null;

  const [searchQuery, setSearchQuery] = useState('');
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedDriverId, setSelectedDriverId] = useState<number | ''>('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(!!selectedJobId);

  const [newPickup, setNewPickup] = useState('');
  const [newDropoff, setNewDropoff] = useState('');
  const [newPriority, setNewPriority] = useState<JobPriority>('Normal');
  const [newNotes, setNewNotes] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(isCreateOpenParam);

  const { data: pagedJobs, isLoading, isFetching } = useQuery({
    queryKey: ['jobs', statusFilter, pageParam],
    queryFn: () =>
      jobsApi.getJobs({
        status: statusFilter === 'All' ? undefined : statusFilter,
        page: pageParam,
        pageSize: 10,
      }),
  });

  const { data: jobDetail } = useQuery({
    queryKey: ['jobDetail', selectedJobId],
    queryFn: () => (selectedJobId ? jobsApi.getJob(selectedJobId) : null),
    enabled: !!selectedJobId,
  });

  const selectedJob: Job | null =
    jobDetail ||
    (pagedJobs?.items && selectedJobId
      ? pagedJobs.items.find((j) => j.id === selectedJobId) || null
      : null);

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
          queryClient.invalidateQueries({ queryKey: ['jobs'] });
          queryClient.invalidateQueries({ queryKey: ['jobDetail', _jobId] });
          queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
        },
        (jobId: number) => {
          queryClient.invalidateQueries({ queryKey: ['jobs'] });
          queryClient.invalidateQueries({ queryKey: ['jobDetail', jobId] });
          queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['jobs'] });
          queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
        }
      );

      await signalR.joinDispatcherGroup();
      if (selectedJobId) {
        await signalR.joinJobGroup(selectedJobId);
      }
    };

    setupSignalR();

    return () => {
      signalR.leaveDispatcherGroup();
      if (selectedJobId) {
        signalR.leaveJobGroup(selectedJobId);
      }
    };
  }, [queryClient, selectedJobId]);

  const createJobMutation = useMutation({
    mutationFn: (input: CreateJobInput) => jobsApi.createJob(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
      setIsCreateModalOpen(false);
      setNewPickup('');
      setNewDropoff('');
      setNewNotes('');
      setSearchParams((prev) => {
        prev.delete('create');
        return prev;
      });
    },
    onError: (err: unknown) => {
      if (axios.isAxiosError(err)) {
        setActionError(err.response?.data?.detail || 'Failed to create job.');
      }
    },
  });

  const assignJobMutation = useMutation({
    mutationFn: ({ jobId, driverId }: { jobId: number; driverId: number }) =>
      jobsApi.assignJob(jobId, driverId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['jobDetail', selectedJobId] });
      queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
      setIsAssignModalOpen(false);
      setActionError(null);
    },
    onError: (err: unknown) => {
      if (axios.isAxiosError(err)) {
        setActionError(err.response?.data?.detail || 'Assignment rejected.');
      }
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ jobId, status }: { jobId: number; status: JobStatus }) =>
      jobsApi.updateJobStatus(jobId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['jobDetail', selectedJobId] });
      queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
      setActionError(null);
    },
    onError: (err: unknown) => {
      if (axios.isAxiosError(err)) {
        setActionError(err.response?.data?.detail || 'Status transition rejected.');
      }
    },
  });

  const handleFilterChange = (newStatus: JobStatus | 'All') => {
    setSearchParams((prev) => {
      if (newStatus === 'All') prev.delete('status');
      else prev.set('status', newStatus);
      prev.set('page', '1');
      return prev;
    });
  };

  const handlePageChange = (newPage: number) => {
    setSearchParams((prev) => {
      prev.set('page', newPage.toString());
      return prev;
    });
  };

  const openJobDetail = (job: Job) => {
    setActionError(null);
    setSearchParams((prev) => {
      prev.set('jobId', job.id.toString());
      return prev;
    });
    setDrawerOpen(true);
  };

  const closeJobDetail = () => {
    setActionError(null);
    setSearchParams((prev) => {
      prev.delete('jobId');
      return prev;
    });
    setDrawerOpen(false);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPickup || !newDropoff) return;

    createJobMutation.mutate({
      pickupAddress: newPickup,
      pickupLat: -26.2041,
      pickupLng: 28.0473,
      dropoffAddress: newDropoff,
      dropoffLat: -26.1952,
      dropoffLng: 28.0345,
      priority: newPriority,
      notes: newNotes || undefined,
    });
  };

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJob || selectedDriverId === '') return;
    assignJobMutation.mutate({ jobId: selectedJob.id, driverId: Number(selectedDriverId) });
  };

  const filteredJobs = pagedJobs?.items?.filter((j) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      j.id.toString().includes(q) ||
      j.pickupAddress.toLowerCase().includes(q) ||
      j.dropoffAddress.toLowerCase().includes(q) ||
      (j.assignedDriver && j.assignedDriver.fullName.toLowerCase().includes(q))
    );
  });

  const totalPages = pagedJobs ? Math.ceil(pagedJobs.totalCount / pagedJobs.pageSize) : 1;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Sticky Filter Bar */}
      <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--neu-raised-sm)] z-10">
        <div className="p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mr-2 flex items-center gap-1">
              <Filter className="h-3 w-3" />
              Status:
            </span>
            {STATUS_FILTERS.map((s) => (
              <button
                key={s}
                onClick={() => handleFilterChange(s)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-[10px] font-medium transition-all shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]',
                  statusFilter === s
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/15 text-[var(--color-accent)] shadow-[var(--neu-pressed)]'
                    : 'border-[var(--border-hairline)] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-main)]'
                )}
              >
                {s === 'InTransit' ? 'In Transit' : s}
              </button>
            ))}
            {(statusFilter !== 'All' || searchQuery) && (
              <button
                onClick={() => {
                  handleFilterChange('All');
                  setSearchQuery('');
                }}
                className="rounded-full border px-2.5 py-1 text-[10px] font-medium text-[var(--text-muted)] border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-main)] transition-colors shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
              >
                Clear filters
              </button>
            )}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Filter by ID or address..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-main)] shadow-[var(--neu-pressed)] focus:outline-none focus:border-[var(--color-accent)]"
            />
          </div>

          <Button onClick={() => setIsCreateModalOpen(true)} size="sm">
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            Create Job
          </Button>
        </div>
      </div>

      {/* Data Table */}
      <div className="flex-1 overflow-auto">
        {isLoading ? (
          <div className="p-6 space-y-3">
            <Skeleton variant="table-row" />
            <Skeleton variant="table-row" />
            <Skeleton variant="table-row" />
            <Skeleton variant="table-row" />
          </div>
        ) : !filteredJobs || filteredJobs.length === 0 ? (
          <div className="p-12">
            <EmptyState
              message={statusFilter === 'All' ? 'No jobs found.' : `No jobs with status '${statusFilter}'.`}
              description="Create a new delivery job or reset the filter."
              action={
                <Button size="sm" variant="outline" onClick={() => handleFilterChange('All')}>
                  Clear filter
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[10px] border-collapse min-w-[820px]">
              <thead className="sticky top-0 z-10 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] uppercase tracking-wider font-semibold shadow-[var(--neu-raised-sm)]">
                <tr>
                  <th className="px-4 py-2.5">Job ID</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Priority</th>
                  <th className="px-4 py-2.5">Route</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Assigned Driver</th>
                  <th className="px-4 py-2.5 text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredJobs.map((job) => (
                  <tr
                    key={job.id}
                    onClick={() => openJobDetail(job)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openJobDetail(job);
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={`View details for Job #${job.id}`}
                    className="cursor-pointer transition-colors hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-inset"
                  >
                    <td className="px-4 py-3 font-mono font-bold text-[var(--color-accent)] tabular-nums">
                      #{job.id}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={job.status} size="sm" />
                    </td>
                    <td className="px-4 py-3 font-mono text-[10px]">
                      <span className={cn(
                        'font-medium',
                        job.priority === 'High' ? 'text-[var(--color-warning)]' :
                        job.priority === 'Low' ? 'text-[var(--color-info)]' :
                        'text-[var(--text-main)]'
                      )}>
                        {job.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3 max-w-[200px] truncate">
                      <div className="font-medium text-[var(--text-main)]">{job.pickupAddress}</div>
                      <div className="text-[9px] text-[var(--text-muted)] mt-0.5">
                        <span className="text-[var(--text-muted)] mx-0.5">→</span>
                        <span className="text-[var(--text-muted)]">{job.dropoffAddress}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)] truncate max-w-xs">
                      {job.assignedDriver ? job.assignedDriver.fullName : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {job.assignedDriver ? (
                        <div className="flex items-center gap-1">
                          <span className="font-medium text-[var(--text-main)] tabular-nums">
                            {job.assignedDriver.fullName}
                          </span>
                          <span className="text-[9px] text-[var(--text-muted)] tabular-nums">
                            ({job.assignedDriver.vehicleReg})
                          </span>
                        </div>
                      ) : (
                        <span className="italic text-[var(--text-muted)]">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-[var(--text-muted)] tabular-nums">
                      {new Date(job.createdAt).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagedJobs && pagedJobs.totalCount > 0 && (
          <div className="flex items-center justify-between border-t border-[var(--border-hairline)] px-4 py-2.5 bg-[var(--bg-surface)] shadow-[var(--neu-raised-sm)]">
            <p className="text-[10px] text-[var(--text-muted)]">
              Showing <span className="font-semibold tabular-nums text-[var(--text-main)]">{filteredJobs?.length}</span> of{' '}
              <span className="font-semibold tabular-nums text-[var(--text-main)]">{pagedJobs.totalCount}</span> jobs
            </p>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={pageParam <= 1 || isFetching}
                onClick={() => handlePageChange(pageParam - 1)}
                aria-label="Previous page"
                className="shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="text-[10px] font-medium text-[var(--text-muted)] tabular-nums">
                Page {pageParam} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={pageParam >= totalPages || isFetching}
                onClick={() => handlePageChange(pageParam + 1)}
                aria-label="Next page"
                className="shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Slide-Over Detail Drawer */}
      <Drawer
        isOpen={drawerOpen && !!selectedJob}
        onClose={closeJobDetail}
        title={selectedJob ? `Job #${selectedJob.id}` : ''}
        subtitle="Full job manifest & status transitions"
        width="w-[420px]"
      >
        {selectedJob && (
          <div className="space-y-5 text-[11px]">
            {actionError && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-400">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2">
                <StatusBadge status={selectedJob.status} />
                <StatusBadge status={selectedJob.priority} />
              </div>
              <span className="font-mono text-[9px] text-[var(--text-muted)] tabular-nums">
                Version: {selectedJob.version}
              </span>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/50 p-3 space-y-2">
              <div className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[var(--color-success)]" />
                <span className="font-semibold text-[var(--text-muted)] uppercase tracking-wider">Pickup</span>
              </div>
              <div className="font-medium text-[var(--text-main)]">{selectedJob.pickupAddress}</div>
              <div className="font-mono text-[9px] text-[var(--text-muted)] tabular-nums">
                {selectedJob.pickupLat.toFixed(5)}, {selectedJob.pickupLng.toFixed(5)}
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-2">
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[var(--color-danger)]" />
                  <span className="font-semibold text-[var(--text-muted)] uppercase tracking-wider">Dropoff</span>
                </div>
                <div className="font-medium text-[var(--text-main)]">{selectedJob.dropoffAddress}</div>
                <div className="font-mono text-[9px] text-[var(--text-muted)] tabular-nums">
                  {selectedJob.dropoffLat.toFixed(5)}, {selectedJob.dropoffLng.toFixed(5)}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/50 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-muted)] uppercase tracking-wider flex items-center gap-1">
                  <UserCheck className="h-3 w-3" />
                  Assigned Driver
                </span>
                {selectedJob.status === 'Pending' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedDriverId('');
                      setIsAssignModalOpen(true);
                    }}
                  >
                    Assign Driver
                  </Button>
                )}
                {selectedJob.status === 'Assigned' && (
                  <Button
                    size="sm"
                    variant="outline"
                    isLoading={updateStatusMutation.isPending}
                    onClick={() =>
                      updateStatusMutation.mutate({ jobId: selectedJob.id, status: 'Pending' })
                    }
                  >
                    <RotateCcw className="h-3 w-3 mr-1" />
                    Unassign
                  </Button>
                )}
              </div>

              {selectedJob.assignedDriver ? (
                <div className="flex items-center justify-between pt-1">
                  <div>
                    <p className="font-medium text-[var(--text-main)]">{selectedJob.assignedDriver.fullName}</p>
                    <p className="text-[9px] text-[var(--text-muted)] tabular-nums">
                      Vehicle: {selectedJob.assignedDriver.vehicleReg}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-[10px] text-[var(--text-muted)] italic">No driver assigned yet.</p>
              )}
            </div>

            {selectedJob.notes && (
              <div className="rounded-lg border border-[var(--border-hairline)] p-3">
                <p className="font-semibold text-[var(--text-muted)] uppercase tracking-wider text-[9px]">
                  Delivery Instructions & Notes
                </p>
                <p className="text-xs text-[var(--text-main)] mt-1 whitespace-pre-wrap">
                  {selectedJob.notes}
                </p>
              </div>
            )}

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-1 text-[9px] text-[var(--text-muted)]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" /> Created:
                </span>
                <span className="font-mono tabular-nums text-[var(--text-main)]">
                  {new Date(selectedJob.createdAt).toUTCString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Last Updated:</span>
                <span className="font-mono tabular-nums text-[var(--text-main)]">
                  {new Date(selectedJob.updatedAt).toUTCString()}
                </span>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Driver Assignment Modal */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        title="Assign Driver"
        subtitle={`Select a fleet driver for Job #${selectedJob?.id}`}
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4 text-[11px]">
          <div>
            <label className="block font-medium text-[var(--text-muted)] mb-1.5">
              Select Fleet Driver
            </label>
            <select
              value={selectedDriverId}
              onChange={(e) => setSelectedDriverId(e.target.value ? Number(e.target.value) : '')}
              required
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-main)] shadow-[var(--neu-pressed)] focus:outline-none focus:border-[var(--color-accent)]"
            >
              <option value="">-- Choose a driver --</option>
              {drivers?.map((driver) => {
                const isOffline = driver.currentStatus === 'Offline';
                return (
                  <option key={driver.id} value={driver.id} disabled={isOffline}>
                    {driver.fullName} ({driver.vehicleReg}) — {driver.currentStatus}
                  </option>
                );
              })}
            </select>
            <p className="text-[9px] text-[var(--text-muted)] mt-1">
              Offline drivers cannot be assigned per dispatch policy.
            </p>
          </div>

          <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-[var(--border-hairline)]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAssignModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={selectedDriverId === ''}
              isLoading={assignJobMutation.isPending}
              className="shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
            >
              Confirm Assignment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Job Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create New Delivery Job"
        subtitle="Enter pickup and dropoff details"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4 text-[11px]">
          <Input
            label="Pickup Address"
            placeholder="e.g. 14 Logistics Way, Industrial Park"
            value={newPickup}
            onChange={(e) => setNewPickup(e.target.value)}
            required
          />

          <Input
            label="Dropoff Address"
            placeholder="e.g. 88 Commercial Blvd, Suite 400"
            value={newDropoff}
            onChange={(e) => setNewDropoff(e.target.value)}
            required
          />

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-muted)]">
              Priority Level
            </label>
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as JobPriority)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm text-[var(--text-main)] shadow-[var(--neu-pressed)] focus:outline-none focus:border-[var(--color-accent)]"
            >
              <option value="Low">Low</option>
              <option value="Normal">Normal</option>
              <option value="High">High</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-muted)]">
              Delivery Notes (Optional)
            </label>
            <textarea
              rows={3}
              placeholder="Gate code, loading dock number, recipient instructions..."
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] shadow-[var(--neu-pressed)] focus:outline-none focus:border-[var(--color-accent)]"
            />
          </div>

          <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-[var(--border-hairline)]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCreateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" isLoading={createJobMutation.isPending}>
              Create Job
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
