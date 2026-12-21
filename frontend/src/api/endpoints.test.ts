import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as endpoints from './endpoints';
import { api } from './client';
import type { TripSheet, CreateTripSheetInput, AddJobsToTripSheetInput } from '../types';

vi.mock('./client', () => ({
  api: {
    post: vi.fn(),
    get: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockTripSheet: TripSheet = {
  tripSheetId: 1,
  tripNumber: 'TS-001',
  status: 0,
  dispatchDestinationCategory: 'Local',
  driverId: 1,
  driverName: 'John Doe',
  tripStartDateTime: null,
  tripEndDateTime: null,
  createdByUserId: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  items: [],
};

beforeEach(() => {
  vi.clearAllMocks();
});

const mockPost = vi.mocked(api.post);
const mockGet = vi.mocked(api.get);
const mockPatch = vi.mocked(api.patch);
const mockDelete = vi.mocked(api.delete);

describe('tripSheetApi', () => {
  describe('getOpen', () => {
    it('calls GET /api/tripsheets/open', async () => {
      mockGet.mockResolvedValue({ data: [mockTripSheet] });
      const result = await endpoints.tripSheetApi.getOpen();
      expect(mockGet).toHaveBeenCalledWith('/tripsheets/open');
      expect(result).toEqual([mockTripSheet]);
    });
  });

  describe('getById', () => {
    it('calls GET /api/tripsheets/{id}', async () => {
      mockGet.mockResolvedValue({ data: mockTripSheet });
      const result = await endpoints.tripSheetApi.getById(1);
      expect(mockGet).toHaveBeenCalledWith('/tripsheets/1');
      expect(result).toEqual(mockTripSheet);
    });
  });

  describe('getByDriver', () => {
    it('calls GET /api/tripsheets/driver/{id}', async () => {
      mockGet.mockResolvedValue({ data: [mockTripSheet] });
      const result = await endpoints.tripSheetApi.getByDriver(1);
      expect(mockGet).toHaveBeenCalledWith('/tripsheets/driver/1');
      expect(result).toEqual([mockTripSheet]);
    });
  });

  describe('create', () => {
    it('calls POST /api/tripsheets without createdByUserId', async () => {
      mockPost.mockResolvedValue({ data: mockTripSheet });
      const input: CreateTripSheetInput = {
        tripNumber: 'TS-002',
        driverId: 2,
        driverName: 'Jane Smith',
        category: 'Local',
        jobIds: [10, 11],
      };
      const result = await endpoints.tripSheetApi.create(input);
      expect(mockPost).toHaveBeenCalledWith('/tripsheets', {
        tripNumber: 'TS-002',
        driverId: 2,
        driverName: 'Jane Smith',
        category: 'Local',
        jobIds: [10, 11],
      });
      expect(result).toEqual(mockTripSheet);
      // Verify createdByUserId is NOT sent (comes from JWT)
      const callArg = mockPost.mock.calls[0][1] as Record<string, unknown>;
      expect(callArg.createdByUserId).toBeUndefined();
    });
  });

  describe('addJobs', () => {
    it('calls POST /api/tripsheets/{id}/jobs', async () => {
      mockPost.mockResolvedValue({ data: mockTripSheet });
      const input: AddJobsToTripSheetInput = { jobIds: [12, 13] };
      const result = await endpoints.tripSheetApi.addJobs(1, input);
      expect(mockPost).toHaveBeenCalledWith('/tripsheets/1/jobs', { jobIds: [12, 13] });
      expect(result).toEqual(mockTripSheet);
    });
  });

  describe('removeJob', () => {
    it('calls DELETE /api/tripsheets/{tripSheetId}/jobs/{jobId}', async () => {
      mockDelete.mockResolvedValue({ data: mockTripSheet });
      const result = await endpoints.tripSheetApi.removeJob(1, 12);
      expect(mockDelete).toHaveBeenCalledWith('/tripsheets/1/jobs/12');
      expect(result).toEqual(mockTripSheet);
    });
  });

  describe('reorderStops', () => {
    it('calls PATCH /api/tripsheets/{id}/reorder with itemIdToStopNumber map', async () => {
      mockPatch.mockResolvedValue({ data: mockTripSheet });
      const itemIdToStopNumber = { 1: 1, 2: 2 };
      const result = await endpoints.tripSheetApi.reorderStops(1, itemIdToStopNumber);
      expect(mockPatch).toHaveBeenCalledWith('/tripsheets/1/reorder', { '1': 1, '2': 2 });
      expect(result).toEqual(mockTripSheet);
    });
  });

  describe('depart', () => {
    it('calls POST /api/tripsheets/{id}/depart', async () => {
      mockPost.mockResolvedValue({ data: { ...mockTripSheet, status: 1 } });
      const result = await endpoints.tripSheetApi.depart(1);
      expect(mockPost).toHaveBeenCalledWith('/tripsheets/1/depart');
      expect(result.status).toBe(1);
    });
  });

  describe('returnTrip', () => {
    it('calls POST /api/tripsheets/{id}/return', async () => {
      mockPost.mockResolvedValue({ data: { ...mockTripSheet, status: 2 } });
      const result = await endpoints.tripSheetApi.returnTrip(1);
      expect(mockPost).toHaveBeenCalledWith('/tripsheets/1/return');
      expect(result.status).toBe(2);
    });
  });

  describe('complete', () => {
    it('calls POST /api/tripsheets/{id}/complete', async () => {
      mockPost.mockResolvedValue({ data: { ...mockTripSheet, status: 3 } });
      const result = await endpoints.tripSheetApi.complete(1);
      expect(mockPost).toHaveBeenCalledWith('/tripsheets/1/complete');
      expect(result.status).toBe(3);
    });
  });

  describe('cancel', () => {
    it('calls POST /api/tripsheets/{id}/cancel', async () => {
      mockPost.mockResolvedValue({ data: { ...mockTripSheet, status: 4 } });
      const result = await endpoints.tripSheetApi.cancel(1);
      expect(mockPost).toHaveBeenCalledWith('/tripsheets/1/cancel');
      expect(result.status).toBe(4);
    });
  });

  describe('deleteTripSheet', () => {
    it('calls DELETE /api/tripsheets/{id}', async () => {
      mockDelete.mockResolvedValue({ data: undefined, status: 204 });
      await endpoints.tripSheetApi.delete(1);
      expect(mockDelete).toHaveBeenCalledWith('/tripsheets/1');
    });
  });
});
