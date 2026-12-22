import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { driversApi, jobsApi } from '../api/endpoints';
import type { Job, JobStatus } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { DriverMap } from '../components/ui/DriverMap';
import {
  Navigation,
  CheckCircle,
  XCircle,
  MapPin,
  FileText,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import axios from 'axios';
import { getSignalR } from '../services/signalr';

export const DriverViewPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedJobForFail, setSelectedJobForFail] = useState<Job | null>(null);
  const [transitionError, setTransitionError] = useState<string | null>(null);

  const { data: jobs, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['myJobs'],
    queryFn: driversApi.getMyJobs,
    refetchInterval: 15000,
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ jobId, status }: { jobId: number; status: JobStatus }) =>
      jobsApi.updateJobStatus(jobId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myJobs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
      setSelectedJobForFail(null);
      setTransitionError(null);
    },
    onError: (err: unknown) => {
      if (axios.isAxiosError(err)) {
        setTransitionError(err.response?.data?.detail || 'Failed to update job status.');
      } else {
        setTransitionError('Network error while updating delivery.');
      }
    },
  });

  const handleStartDelivery = (jobId: number) => {
    setTransitionError(null);
    updateStatusMutation.mutate({ jobId, status: 'InTransit' });
  };

  const handleCompleteDelivery = (jobId: number) => {
    setTransitionError(null);
    updateStatusMutation.mutate({ jobId, status: 'Delivered' });
  };

  const handleConfirmFailed = () => {
    if (!selectedJobForFail) return;
    setTransitionError(null);
    updateStatusMutation.mutate({ jobId: selectedJobForFail.id, status: 'Failed' });
  };

  const activeJobs = jobs?.filter((j) => j.status === 'Assigned' || j.status === 'InTransit') || [];
  const completedJobs = jobs?.filter((j) => j.status === 'Delivered' || j.status === 'Failed') || [];

  const mapJobs = activeJobs.flatMap((job) => [
    {
      lat: job.pickupLat,
      lng: job.pickupLng,
      address: job.pickupAddress,
      type: 'pickup' as const,
      jobId: job.id,
      status: job.status,
    },
    {
      lat: job.dropoffLat,
      lng: job.dropoffLng,
      address: job.dropoffAddress,
      type: 'dropoff' as const,
      jobId: job.id,
      status: job.status,
    },
  ]);

  const [driverLocation, setDriverLocation] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    const signalR = getSignalR();
    if (!signalR) return;

    const setupSignalR = async () => {
      await signalR.startDriverHub(
        (_driverId: number, lat: number, lng: number) => {
          setDriverLocation({ lat, lng });
        },
        (_driverId: number, _status: string) => {
          queryClient.invalidateQueries({ queryKey: ['myJobs'] });
        }
      );

      await signalR.startJobHub(
        (_jobId: number, _status: string) => {
          queryClient.invalidateQueries({ queryKey: ['myJobs'] });
        },
        (_jobId) => {
          queryClient.invalidateQueries({ queryKey: ['myJobs'] });
        },
        undefined,
        undefined
      );
    };

    setupSignalR();

    return () => {
      // Driver should not be in dispatcher group; only leave driver-related groups
    };
  }, [queryClient]);

  return (
    <div className="flex flex-col h-full overflow-hidden bg-[var(--bg-page)]">
      {/* Driver Header */}
      <header className="shrink-0 p-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--neu-raised-sm)]">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[var(--text-main)] leading-none">
              My Delivery Manifest
            </h2>
            <p className="text-[10px] text-[var(--text-muted)] mt-0.5 leading-none">
              Tap cards to execute stop-by-stop delivery transitions
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
            aria-label="Refresh job list"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefetching ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </header>

      {transitionError && (
        <div className="p-4 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-400 shadow-[var(--neu-raised-sm)]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{transitionError}</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4">
        {/* Top 60%: Active Route Map */}
        {activeJobs.length > 0 && (
          <div className="mb-4">
            <Card raised className="h-[60vh] min-h-[300px] overflow-hidden">
              <DriverMap
                jobs={mapJobs}
                driverLocation={driverLocation || undefined}
                className="h-full w-full"
              />
              <p className="text-[10px] text-[var(--text-muted)] text-center mt-2">
                {driverLocation ? '📍 Live location tracked' : '📍 Route overview (live when driving)'}
              </p>
            </Card>
          </div>
        )}

        {/* Bottom 40%: Action Sheet */}
        <div className="space-y-4">
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Active Stops ({activeJobs.length})
          </h3>

          {isLoading ? (
            <div className="space-y-4">
              <Skeleton variant="card" />
              <Skeleton variant="card" />
            </div>
          ) : activeJobs.length === 0 ? (
            <EmptyState
              message="No active jobs assigned to you right now."
              description="Your dispatcher will notify you when new stops are added to your route."
            />
          ) : (
            activeJobs.map((job) => {
              const isPendingStart = job.status === 'Assigned';
              const isInTransit = job.status === 'InTransit';

              return (
                <Card
                  key={job.id}
                  raised
                  className="p-5 border-l-4 border-l-[var(--color-accent)] space-y-4 shadow-[var(--neu-raised)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-base text-[var(--text-main)] tabular-nums">
                      Job #{job.id}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={job.priority} size="sm" />
                      <StatusBadge status={job.status} size="sm" />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/50 p-3 text-xs">
                      <div className="flex items-center gap-1.5 mb-1">
                        <MapPin className="h-3.5 w-3.5 text-[var(--color-success)]" />
                        <span className="font-semibold text-[var(--text-muted)] uppercase tracking-wider">Pickup Stop</span>
                      </div>
                      <p className="font-semibold text-[var(--text-main)]">{job.pickupAddress}</p>
                    </div>

                    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/50 p-3 text-xs">
                      <div className="flex items-center gap-1.5 mb-1">
                        <MapPin className="h-3.5 w-3.5 text-[var(--color-danger)]" />
                        <span className="font-semibold text-[var(--text-muted)] uppercase tracking-wider">Dropoff Destination</span>
                      </div>
                      <p className="font-semibold text-[var(--text-main)]">{job.dropoffAddress}</p>
                    </div>

                    {job.notes && (
                      <div className="flex items-start gap-2 text-xs text-[var(--text-muted)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/50 p-2.5">
                        <FileText className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[var(--text-muted)]" />
                        <p className="leading-snug">{job.notes}</p>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-2 space-y-2">
                    {isPendingStart && (
                      <Button
                        size="lg"
                        variant="primary"
                        className="w-full h-14 text-sm font-semibold shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
                        isLoading={updateStatusMutation.isPending}
                        onClick={() => handleStartDelivery(job.id)}
                      >
                        <Navigation className="h-4 w-4 mr-2" />
                        Start Delivery
                      </Button>
                    )}

                    {isInTransit && (
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          size="lg"
                          variant="danger"
                          className="w-full h-10 text-xs font-semibold shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
                          onClick={() => setSelectedJobForFail(job)}
                        >
                          <XCircle className="h-3.5 w-3.5 mr-1.5" />
                          Report Issue
                        </Button>
                        <Button
                          size="lg"
                          variant="success"
                          className="w-full h-10 text-xs font-semibold shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
                          isLoading={updateStatusMutation.isPending}
                          onClick={() => handleCompleteDelivery(job.id)}
                        >
                          <CheckCircle className="h-4 w-4 mr-1.5" />
                          Delivered
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>

        {/* Completed deliveries history */}
        {completedJobs.length > 0 && (
          <div className="mt-6 space-y-3 pt-6 border-t border-[var(--border-hairline)]">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Completed Today ({completedJobs.length})
            </h3>
            <div className="space-y-2">
              {completedJobs.map((job) => (
                <div
                  key={job.id}
                  className="flex items-center justify-between p-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/50 text-[10px] shadow-[var(--neu-raised-sm)]"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[var(--text-main)] tabular-nums">
                        Job #{job.id}
                      </span>
                      <StatusBadge status={job.status} size="sm" />
                    </div>
                    <p className="text-[var(--text-muted)] mt-0.5 truncate max-w-xs">
                      {job.dropoffAddress}
                    </p>
                  </div>
                  <span className="font-mono text-[var(--text-muted)] tabular-nums">
                    {new Date(job.updatedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Report Failed Confirmation Modal */}
      <Modal
        isOpen={!!selectedJobForFail}
        onClose={() => setSelectedJobForFail(null)}
        title="Mark Delivery as Failed"
        subtitle={`Confirm exception for Job #${selectedJobForFail?.id}`}
      >
        <div className="space-y-4 text-[11px]">
          <p className="text-[var(--text-main)]">
            Are you sure you want to mark this stop as <strong className="text-[var(--color-danger)]">Failed</strong>?
          </p>
          <p className="text-[var(--text-muted)]">
            This will mark the job as terminal and notify dispatch for immediate follow-up.
          </p>

          <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-[var(--border-hairline)]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectedJobForFail(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={updateStatusMutation.isPending}
              onClick={handleConfirmFailed}
              className="shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
            >
              Confirm Failed
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
