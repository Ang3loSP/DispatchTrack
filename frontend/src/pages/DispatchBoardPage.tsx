import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { jobsApi, driversApi, tripSheetApi } from '../api/endpoints';
import type { TripSheet } from '../types';
import { Card } from '../components/ui/Card';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Search, GripVertical, ArrowRight, X, Plus, MapPin, ChevronRight } from 'lucide-react';
import { getSignalR } from '../services/signalr';
import { cn } from '../utils/cn';
import { DriverMap } from '../components/ui/DriverMap';

interface TripSheetJobPoint {
  lat: number;
  lng: number;
  address: string;
  type: 'pickup' | 'dropoff';
  jobId: number;
  status: string;
  stopNumber?: number;
}

export const DispatchBoardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [tripNumber, setTripNumber] = useState('');
  const [selectedDriverId, setSelectedDriverId] = useState<number | null>(null);
  const [selectedJobIds, setSelectedJobIds] = useState<number[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [tripSheetToView, setTripSheetToView] = useState<TripSheet | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { data: openTripSheets } = useQuery({
    queryKey: ['tripSheets', 'open'],
    queryFn: tripSheetApi.getOpen,
  });

  const { data: drivers } = useQuery({
    queryKey: ['drivers', 'available'],
    queryFn: driversApi.getDrivers,
  });

  const { data: jobs, isLoading: isLoadingJobs } = useQuery({
    queryKey: ['jobs', 'dispatch-queue'],
    queryFn: () => jobsApi.getJobs({ status: 'Pending', page: 1, pageSize: 50 }),
  });

  useEffect(() => {
    const signalR = getSignalR();
    if (!signalR) return;

    const setupSignalR = async () => {
      await signalR.startJobHub(
        (_jobId, _status) => {
          queryClient.invalidateQueries({ queryKey: ['jobs', 'dispatch-queue'] });
          queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
        },
        (_jobId, _driverId, _driverName) => {
          queryClient.invalidateQueries({ queryKey: ['jobs', 'dispatch-queue'] });
          queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
        },
        (_jobId) => {
          queryClient.invalidateQueries({ queryKey: ['jobs', 'dispatch-queue'] });
          queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
        }
      );

      await signalR.startTripSheetHub(
        (_tripSheet) => {
          queryClient.invalidateQueries({ queryKey: ['tripSheets', 'open'] });
        },
        (_tripSheetId, _status) => {
          queryClient.invalidateQueries({ queryKey: ['tripSheets', 'open'] });
        },
        (_tripSheetId) => {
          queryClient.invalidateQueries({ queryKey: ['tripSheets', 'open'] });
        },
        (_tripSheetId) => {
          queryClient.invalidateQueries({ queryKey: ['tripSheets', 'open'] });
        },
        (_tripSheetId) => {
          queryClient.invalidateQueries({ queryKey: ['tripSheets', 'open'] });
        }
      );

      await signalR.joinDispatchersGroupTripSheet();
    };

    setupSignalR();

    return () => {
      signalR.leaveDispatchersGroupTripSheet();
    };
  }, [queryClient]);

  const availableDrivers = drivers?.filter(d => d.currentStatus === 'Available') || [];
  const pendingJobs = jobs?.items.filter(job => {
    const matchesSearch = job.pickupAddress.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.dropoffAddress.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.id.toString().includes(searchQuery);
    return matchesSearch;
  }) || [];

  const tripSheetJobs: TripSheetJobPoint[] = selectedJobIds.map(id => {
    const job = jobs?.items.find(j => j.id === id);
    if (!job) return null;
    return [
      {
        lat: job.pickupLat,
        lng: job.pickupLng,
        address: job.pickupAddress,
        type: 'pickup' as const,
        jobId: job.id,
        status: job.status,
        stopNumber: 1,
      },
      {
        lat: job.dropoffLat,
        lng: job.dropoffLng,
        address: job.dropoffAddress,
        type: 'dropoff' as const,
        jobId: job.id,
        status: job.status,
        stopNumber: 2,
      },
    ];
  }).flat() as TripSheetJobPoint[];

  const handleJobSelect = (jobId: number, checked: boolean) => {
    setSelectedJobIds(prev => checked ? [...prev, jobId] : prev.filter(id => id !== jobId));
  };

  const createTripSheetMutation = useMutation({
    mutationFn: () => tripSheetApi.create({
      tripNumber: tripNumber,
      driverId: selectedDriverId!,
      driverName: availableDrivers.find(d => d.id === selectedDriverId)?.fullName || '',
      category: 'Local',
      jobIds: selectedJobIds,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tripSheets', 'open'] });
      queryClient.invalidateQueries({ queryKey: ['jobs', 'dispatch-queue'] });
      setTripNumber('');
      setSelectedDriverId(null);
      setSelectedJobIds([]);
      setIsCreating(false);
      setDrawerOpen(false);
    },
    onError: (error) => {
      console.error('Failed to create trip sheet:', error);
      alert('Failed to create trip sheet. Please try again.');
    },
  });

  const removeJobMutation = useMutation({
    mutationFn: ({ tripSheetId, jobId }: { tripSheetId: number; jobId: number }) =>
      tripSheetApi.removeJob(tripSheetId, jobId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tripSheets', 'open'] });
      queryClient.invalidateQueries({ queryKey: ['jobs', 'dispatch-queue'] });
      setTripSheetToView(null);
      setDrawerOpen(false);
    },
    onError: (error) => {
      console.error('Failed to remove job:', error);
    },
  });

  const reorderStopsMutation = useMutation({
    mutationFn: ({ id, itemIdToStopNumber }: { id: number; itemIdToStopNumber: Record<number, number> }) =>
      tripSheetApi.reorderStops(id, itemIdToStopNumber),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tripSheets', 'open'] });
    },
    onError: (error) => {
      console.error('Failed to reorder stops:', error);
    },
  });

  const departTripMutation = useMutation({
    mutationFn: (id: number) => tripSheetApi.depart(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tripSheets', 'open'] });
      queryClient.invalidateQueries({ queryKey: ['jobs', 'dispatch-queue'] });
      setTripSheetToView(null);
      setDrawerOpen(false);
    },
    onError: (error) => {
      console.error('Failed to depart trip:', error);
    },
  });

  const completeTripMutation = useMutation({
    mutationFn: (id: number) => tripSheetApi.complete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tripSheets', 'open'] });
      queryClient.invalidateQueries({ queryKey: ['jobs', 'dispatch-queue'] });
      setTripSheetToView(null);
      setDrawerOpen(false);
    },
    onError: (error) => {
      console.error('Failed to complete trip:', error);
    },
  });

  const cancelTripMutation = useMutation({
    mutationFn: (id: number) => tripSheetApi.cancel(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tripSheets', 'open'] });
      queryClient.invalidateQueries({ queryKey: ['jobs', 'dispatch-queue'] });
      setTripSheetToView(null);
      setDrawerOpen(false);
    },
    onError: (error) => {
      console.error('Failed to cancel trip:', error);
    },
  });

  const deleteTripMutation = useMutation({
    mutationFn: (id: number) => tripSheetApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tripSheets', 'open'] });
      queryClient.invalidateQueries({ queryKey: ['jobs', 'dispatch-queue'] });
      setTripSheetToView(null);
      setDrawerOpen(false);
    },
    onError: (error) => {
      console.error('Failed to delete trip:', error);
    },
  });

  const openTripSheetDetail = (tripSheet: TripSheet) => {
    setTripSheetToView(tripSheet);
    setDrawerOpen(true);
  };

  const handleCreateTripSheet = () => {
    if (!tripNumber.trim() || !selectedDriverId || selectedJobIds.length === 0) {
      alert('Please fill in trip number, select a driver, and select at least one job.');
      return;
    }
    setIsCreating(true);
    createTripSheetMutation.mutate();
  };

  const createTestJobs = async () => {
    const testJobs = [
      {
        pickupAddress: '10 Industrial Ring, Zone 1',
        pickupLat: -33.9249,
        pickupLng: 18.4241,
        dropoffAddress: '45 Harbour View Rd, Waterfront',
        dropoffLat: -33.9015,
        dropoffLng: 18.4190,
        priority: 'Normal' as const,
        notes: 'Fragile electronics. Handle with care.',
      },
      {
        pickupAddress: '12 Central Square, CBD',
        pickupLat: -33.9221,
        pickupLng: 18.4231,
        dropoffAddress: '88 Sunset Blvd, Camps Bay',
        dropoffLat: -33.9510,
        dropoffLng: 18.3780,
        priority: 'High' as const,
        notes: 'Medical supplies. Urgent morning delivery.',
      },
      {
        pickupAddress: '22 Logistics Park, Epping',
        pickupLat: -33.8765,
        pickupLng: 18.5432,
        dropoffAddress: '77 Tyger Valley, Bellville',
        dropoffLat: -33.9123,
        dropoffLng: 18.6012,
        priority: 'Normal' as const,
        notes: 'Bulk pallets. Tailgate required.',
      },
    ];

    for (const job of testJobs) {
      try {
        await jobsApi.createJob(job);
      } catch (error) {
        console.error('Failed to create test job:', error);
      }
    }
    queryClient.invalidateQueries({ queryKey: ['jobs', 'dispatch-queue'] });
  };

  const isDrawerOpen = drawerOpen && !!tripSheetToView;

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between p-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--neu-raised-sm)] shrink-0">
        <div>
          <h1 className="text-lg font-bold text-[var(--text-main)] leading-none">Dispatch Board</h1>
          <p className="text-[10px] text-[var(--text-muted)] mt-0.5 leading-none">
            Split command center • Unassigned queue • Trip sheet builder
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => queryClient.invalidateQueries({ queryKey: ['jobs', 'dispatch-queue'] })}
            disabled={isLoadingJobs}
            className="shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
          >
            <Search className="h-3.5 w-3.5 mr-1 animate-spin" />
            Refresh Queue
          </Button>
        </div>
      </header>

      {/* Main Layout: Left Rail + Right Map */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Rail: Unassigned Queue (~32%) */}
        <div className="w-full lg:w-[32%] lg:max-w-[420px] h-[52%] lg:h-full flex flex-col shrink-0 z-10 border-r border-[var(--border-hairline)] bg-[var(--bg-page)]">
          {/* Queue Header */}
          <div className="p-3 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] flex flex-col gap-2 shrink-0">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Unassigned Queue
                </span>
                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--color-accent)]/15 text-[var(--color-accent)] tabular-nums">
                  {pendingJobs.length}
                </span>
              </div>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">Status = Pending</span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <Input
                placeholder="Filter suburb, ID, or customer..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs shadow-[var(--neu-pressed)]"
              />
            </div>
          </div>

          {/* Job List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-2">
            {isLoadingJobs ? (
              <div className="space-y-2">
                <Skeleton variant="card" />
                <Skeleton variant="card" />
                <Skeleton variant="card" />
              </div>
            ) : pendingJobs.length === 0 ? (
              <div className="p-6 text-center">
                <EmptyState message="No pending jobs in queue" description="Jobs with Pending status will appear here for dispatch." />
              </div>
            ) : (
              pendingJobs.map(job => (
                <div
                  key={job.id}
                  onClick={() => handleJobSelect(job.id, !selectedJobIds.includes(job.id))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleJobSelect(job.id, !selectedJobIds.includes(job.id));
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`Toggle Job #${job.id} selection`}
                  className={cn(
                    'rounded-lg p-2.5 border cursor-pointer transition-all shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]',
                    selectedJobIds.includes(job.id)
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 ring-1 ring-[var(--color-accent)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--color-accent)]/50'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedJobIds.includes(job.id)}
                        onChange={(e) => handleJobSelect(job.id, e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-[var(--border-hairline)] text-[var(--color-accent)] focus:ring-[var(--color-accent)]"
                      />
                      <GripVertical className="h-4 w-4 text-[var(--text-muted)] cursor-grab active:cursor-grabbing shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-xs text-[var(--text-main)] tabular-nums">Job #{job.id}</span>
                          <div className="flex items-center gap-1">
                            <StatusBadge status={job.priority} size="sm" />
                            <StatusBadge status={job.status} size="sm" />
                          </div>
                        </div>
                        <div className="mt-1 space-y-0.5 text-[10px] text-[var(--text-muted)]">
                          <div className="flex items-center gap-1">
                            <MapPin className="h-3 w-3 shrink-0 text-emerald-500" />
                            <span className="truncate font-medium text-[var(--text-main)]">{job.pickupAddress}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <ArrowRight className="h-3 w-3 shrink-0 text-rose-500" />
                            <span className="truncate text-[var(--text-muted)]">{job.dropoffAddress}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleJobSelect(job.id, !selectedJobIds.includes(job.id));
                      }}
                      className={cn(
                        'rounded-lg px-2 py-1 text-xs font-semibold transition-all shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]',
                        selectedJobIds.includes(job.id)
                          ? 'bg-[var(--color-accent)] text-white'
                          : 'bg-[var(--color-accent)]/15 text-[var(--color-accent)] border border-[var(--color-accent)]/20 hover:bg-[var(--color-accent)] hover:text-white'
                      )}
                    >
                      {selectedJobIds.includes(job.id) ? 'In Trip' : '+ Trip'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Create Trip Sheet Footer */}
          <div className="p-3 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-2 shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Input
                placeholder="Trip Number"
                value={tripNumber}
                onChange={(e) => setTripNumber(e.target.value)}
                disabled={isCreating}
                className="text-xs py-1.5"
              />
              <select
                value={selectedDriverId || ''}
                onChange={(e) => setSelectedDriverId(e.target.value ? Number(e.target.value) : null)}
                disabled={isCreating || availableDrivers.length === 0}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-main)] shadow-[var(--neu-pressed)] focus:outline-none focus:border-[var(--color-accent)]"
              >
                <option value="">Driver</option>
                {availableDrivers.map(driver => (
                  <option key={driver.id} value={driver.id}>
                    {driver.fullName}
                  </option>
                ))}
              </select>
            </div>

            {/* Open Trip Sheets */}
            {(openTripSheets?.length || 0) > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mb-2">
                <span className="text-[9px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Open:</span>
                {openTripSheets!.map((ts) => (
                  <button
                    key={ts.tripSheetId}
                    onClick={() => openTripSheetDetail(ts)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-[9px] font-medium transition-all shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]',
                      tripSheetToView?.tripSheetId === ts.tripSheetId
                        ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/15 text-[var(--color-accent)] shadow-[var(--neu-pressed)]'
                        : 'border-[var(--border-hairline)] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-main)]'
                    )}
                  >
                    {ts.tripNumber} ({ts.items?.length || 0})
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={createTestJobs}
                disabled={isCreating}
                className="shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
              >
                <Plus className="h-3.5 w-3.5 mr-1" />
                Test Jobs
              </Button>
              <Button
                variant={selectedJobIds.length === 0 ? 'outline' : 'primary'}
                size="sm"
                disabled={isCreating || !tripNumber.trim() || !selectedDriverId || selectedJobIds.length === 0}
                onClick={handleCreateTripSheet}
                isLoading={isCreating}
                className="shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
              >
                {isCreating ? 'Creating…' : `Create (${selectedJobIds.length})`}
              </Button>
            </div>
            <p className="text-[9px] text-[var(--text-muted)] text-center mt-1">
              Select jobs → pick driver → create trip sheet
            </p>
          </div>
        </div>

        {/* Right: Full-height Map (~68%) */}
        <div className="flex-1 relative h-full bg-[var(--map-bg)] overflow-hidden">
          <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 px-2.5 py-1.5 flex items-center gap-2 shadow-[var(--neu-raised)] backdrop-blur-sm">
              <span className="w-2 h-2 rounded-full bg-[var(--color-info)]" />
              <span className="font-mono text-[10px] text-[var(--text-muted)]">Active Route:</span>
              <span className="font-mono text-[10px] text-[var(--text-main)] tabular-nums">
                {tripSheetJobs.length} stop{tripSheetJobs.length !== 1 ? 's' : ''}
              </span>
            </div>
          </div>

          <DriverMap
            jobs={tripSheetJobs}
            center={[-26.2041, 28.0473]}
            zoom={12}
            className="h-full w-full"
          />
        </div>
      </div>

      {/* Floating Bottom Drawer: Trip Sheet Builder */}
      {isDrawerOpen && tripSheetToView && (
        <div className="absolute bottom-3 left-3 right-3 z-50">
          <Card raised className="print-manifest rounded-xl p-3 shadow-[var(--neu-raised)] max-h-[48vh] flex flex-col border border-[var(--border-hairline)]">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[var(--color-accent)]/15 text-[var(--color-accent)]">
                  {tripSheetToView.tripNumber}
                </span>
                <span className="text-xs font-semibold text-[var(--text-main)]">Trip Sheet Builder</span>
                <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">{tripSheetToView.items?.length || 0} stops</span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  className="neu-inset text-xs rounded-lg px-2 py-1 outline-none font-medium shadow-[var(--neu-pressed)]"
                  defaultValue={tripSheetToView.driverName}
                  disabled
                >
                  <option>{tripSheetToView.driverName}</option>
                </select>
                <Button variant="outline" size="sm" onClick={() => reorderStopsMutation.mutate({
                  id: tripSheetToView.tripSheetId,
                  itemIdToStopNumber: Object.fromEntries(
                    tripSheetToView.items.map((item, idx) => [item.tripSheetItemId, idx + 1])
                  ),
                })} disabled={!tripSheetToView.items.length}>
                  Optimize Route
                </Button>
                <Button variant="primary" size="sm" onClick={() => departTripMutation.mutate(tripSheetToView.tripSheetId)} disabled={tripSheetToView.status !== 0}>
                  Depart Trip
                </Button>
              </div>
            </div>

            {/* Stop Strip */}
            <div className="px-2 py-1 flex items-center gap-2 overflow-x-auto no-scrollbar mb-3">
              {tripSheetToView.items?.length ? (
                <>
                  {tripSheetToView.items
                    .sort((a, b) => a.stopNumber - b.stopNumber)
                    .map((item, idx) => (
                      <>
                        <div
                          key={item.tripSheetItemId}
                          className="shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs shadow-[var(--neu-raised-sm)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                        >
                          <span className="w-5 h-5 rounded-full bg-[var(--color-accent)] text-white font-mono text-[10px] font-bold flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="font-mono text-[11px] font-bold leading-none text-[var(--text-main)]">{item.job?.pickupAddress}</div>
                            <div className="text-[10px] leading-tight mt-0.5 text-[var(--text-muted)] truncate">{item.job?.dropoffAddress}</div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              removeJobMutation.mutate({ tripSheetId: tripSheetToView.tripSheetId, jobId: item.jobId });
                            }}
                            className="ml-1 opacity-40 hover:opacity-100 hover:text-[var(--color-danger)]"
                            title="Remove job"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                        {idx < tripSheetToView.items.length - 1 && (
                          <div key={`arrow-${idx}`} className="w-3 h-3 shrink-0 opacity-40">
                            <ChevronRight className="w-3 h-3" />
                          </div>
                        )}
                      </>
                    ))}
                </>
              ) : (
                <div className="text-xs py-1 text-[var(--text-muted)]">No stops yet — add jobs from the queue.</div>
              )}
            </div>

            {/* Actions */}
            <div className="border-t border-[var(--border-hairline)] pt-3 flex items-center justify-between gap-2">
              <span className="text-[9px] text-[var(--text-muted)] font-mono">
                {tripSheetToView.items?.length || 0} stop{tripSheetToView.items?.length !== 1 ? 's' : ''} • {tripSheetToView.driverName}
              </span>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="sm" onClick={() => completeTripMutation.mutate(tripSheetToView.tripSheetId)} disabled={tripSheetToView.status !== 1}>
                  Complete
                </Button>
                <Button variant="outline" size="sm" onClick={() => cancelTripMutation.mutate(tripSheetToView.tripSheetId)}>
                  Cancel
                </Button>
                <Button variant="danger" size="sm" onClick={() => deleteTripMutation.mutate(tripSheetToView.tripSheetId)}>
                  Delete
                </Button>
                <Button variant="outline" size="sm" onClick={() => window.print()}>
                  <span className="flex items-center gap-1">
                    <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2a2 2 0 012 2v2a2 2 0 002 2v-2a2 2 0 012-2zM9 12h6v1H9z" /></svg>
                    Print
                  </span>
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

export default DispatchBoardPage;
