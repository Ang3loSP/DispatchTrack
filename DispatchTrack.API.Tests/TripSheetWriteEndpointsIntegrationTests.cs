using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DispatchTrack.Api.Data;
using DispatchTrack.Api.DTOs.Auth;
using DispatchTrack.Api.DTOs.Drivers;
using DispatchTrack.Api.DTOs.Jobs;
using DispatchTrack.Api.Models;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DispatchTrack.API.Tests;

public class TripSheetWriteEndpointsIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public TripSheetWriteEndpointsIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    // ---- Helpers ----------------------------------------------------------

    private async Task<HttpClient> LoginAsAsync(string email)
    {
        var client = _factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new LoginRequestDto
        {
            Email = email,
            Password = DataSeeder.DefaultPassword
        });
        response.EnsureSuccessStatusCode();
        var auth = await response.Content.ReadFromJsonAsync<AuthResponseDto>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.AccessToken);
        return client;
    }

    private async Task<List<int>> SeedPendingJobsAsync(HttpClient dispatcher, int count)
    {
        var jobIds = new List<int>();
        for (int i = 0; i < count; i++)
        {
            var response = await dispatcher.PostAsJsonAsync("/api/jobs", new
            {
                PickupAddress = $"ITEST Pickup {i}",
                PickupLat = -33.92,
                PickupLng = 18.42,
                DropoffAddress = $"ITEST Dropoff {i}",
                DropoffLat = -33.90,
                DropoffLng = 18.41,
                Priority = "Normal",
                Notes = $"ITEST {Guid.NewGuid()}"
            });
            response.EnsureSuccessStatusCode();
            var created = await response.Content.ReadFromJsonAsync<JobResponseDto>();
            jobIds.Add(created!.Id);
        }
        return jobIds;
    }

    private async Task<int> GetDriverIdByEmailAsync(HttpClient client, string email)
    {
        var drivers = await client.GetFromJsonAsync<List<DriverResponseDto>>("/api/drivers");
        return drivers!.Single(d => d.Email == email).Id;
    }

    // ---- DTOs (mirror API shapes) ----------------------------------------

    private record TripSheetDto(
        long TripSheetId,
        string TripNumber,
        int Status,
        string? DispatchDestinationCategory,
        int DriverId,
        string DriverName,
        string? TripStartDateTime,
        string? TripEndDateTime,
        int CreatedByUserId,
        string CreatedAt,
        string UpdatedAt,
        List<TripSheetItemDto> Items
    );

    private record TripSheetItemDto(
        long TripSheetItemId,
        long TripSheetId,
        int JobId,
        int StopNumber
    );

    // ---- Create -----------------------------------------------------------

    [Fact]
    public async Task CreateTripSheet_AsDispatcher_Returns200AndAssignsJobs()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 2);

        var response = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var sheet = await response.Content.ReadFromJsonAsync<TripSheetDto>();
        Assert.NotNull(sheet);
        Assert.Equal(2, sheet.Items.Count);
        Assert.Equal(new[] { 1, 2 }, sheet.Items.OrderBy(i => i.StopNumber).Select(i => i.StopNumber));

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        foreach (var jobId in jobIds)
        {
            var job = await db.Jobs.FindAsync(jobId);
            Assert.Equal(JobStatus.Assigned, job!.Status);
            Assert.Equal(driverId, job.AssignedDriverId);
            Assert.Equal(sheet.TripSheetId, job.TripSheetId);
        }
    }

    [Fact]
    public async Task CreateTripSheet_AsDriver_Returns403()
    {
        var driver = await LoginAsAsync("driver@dispatchtrack.local");

        var response = await driver.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId = 1,
            driverName = "Driver",
            category = "Local",
            jobIds = new List<int> { 1 }
        });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task CreateTripSheet_DuplicateTripNumber_Returns400()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 1);
        var tripNumber = $"ITEST-{Guid.NewGuid():N}";

        // Create first sheet
        await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = tripNumber,
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = new List<int> { jobIds[0] }
        });

        // Seed another job for the duplicate attempt
        var jobIds2 = await SeedPendingJobsAsync(dispatcher, 1);

        // Try same trip number again
        var response = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = tripNumber,
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds2
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task CreateTripSheet_NonQueuedJob_Returns400()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");

        // Use the seeded Assigned job (Job #2 from DataSeeder) — not in queue
        var response = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = new List<int> { 2 }
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // ---- Add Jobs ---------------------------------------------------------

    [Fact]
    public async Task AddJobsToTripSheet_AsDispatcher_Returns200()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 2);

        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = new List<int> { jobIds[0] }
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        var addResp = await dispatcher.PostAsJsonAsync($"/api/tripsheets/{sheet!.TripSheetId}/jobs", new
        {
            jobIds = new List<int> { jobIds[1] }
        });

        Assert.Equal(HttpStatusCode.OK, addResp.StatusCode);
        var updated = await addResp.Content.ReadFromJsonAsync<TripSheetDto>();
        Assert.Equal(2, updated!.Items.Count);
    }

    [Fact]
    public async Task AddJobsToTripSheet_AsDriver_Returns403()
    {
        var driver = await LoginAsAsync("driver@dispatchtrack.local");

        var response = await driver.PostAsJsonAsync("/api/tripsheets/1/jobs", new
        {
            jobIds = new List<int> { 1 }
        });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    // ---- Remove Job -------------------------------------------------------

    [Fact]
    public async Task RemoveJobFromTripSheet_AsDispatcher_Returns200()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 2);

        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        var removeResp = await dispatcher.DeleteAsync($"/api/tripsheets/{sheet!.TripSheetId}/jobs/{jobIds[0]}");
        Assert.Equal(HttpStatusCode.OK, removeResp.StatusCode);

        var updated = await removeResp.Content.ReadFromJsonAsync<TripSheetDto>();
        Assert.Single(updated!.Items);
    }

    // ---- Reorder Stops ----------------------------------------------------

    [Fact]
    public async Task ReorderStops_AsDispatcher_Returns200()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 3);

        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        // Reverse stop numbers
        var reorder = sheet!.Items
            .OrderByDescending(i => i.StopNumber)
            .Select((i, idx) => new { i.TripSheetItemId, StopNumber = idx + 1 })
            .ToDictionary(x => (long)x.TripSheetItemId!, x => x.StopNumber);

        var response = await dispatcher.PatchAsJsonAsync($"/api/tripsheets/{sheet.TripSheetId}/reorder", reorder);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // ---- Depart -----------------------------------------------------------

    [Fact]
    public async Task DepartTripSheet_AsDispatcher_Returns200()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 1);

        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        var response = await dispatcher.PostAsync($"/api/tripsheets/{sheet!.TripSheetId}/depart", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var departed = await response.Content.ReadFromJsonAsync<TripSheetDto>();
        Assert.Equal(1, departed!.Status); // InProgress
        Assert.NotNull(departed.TripStartDateTime);
    }

    [Fact]
    public async Task DepartTripSheet_AsDriverOwnTrip_Returns200()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driver = await LoginAsAsync("driver@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 1);

        // Dispatcher creates the trip sheet assigned to the driver
        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        // Driver departs their own trip
        var response = await driver.PostAsync($"/api/tripsheets/{sheet!.TripSheetId}/depart", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task DepartTripSheet_AsDriverNotOwnTrip_Returns403()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverA = await LoginAsAsync("driver@dispatchtrack.local");

        // Create a second driver user
        var admin = await LoginAsAsync("admin@dispatchtrack.local");
        var email = $"itest-driver-b-{Guid.NewGuid():N}@dispatchtrack.local";
        var createResp = await admin.PostAsJsonAsync("/api/users", new
        {
            email,
            password = DataSeeder.DefaultPassword,
            fullName = "ITEST Driver B",
            role = "Driver",
            vehicleReg = "IT-TEST-02"
        });
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);

        // Login as driver B
        var driverB = await LoginAsAsync(email);

        var driverBId = await GetDriverIdByEmailAsync(admin, email);
        var jobIds = await SeedPendingJobsAsync(dispatcher, 1);

        // Dispatcher creates trip sheet assigned to driver B
        var sheetCreate = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId = driverBId,
            driverName = "ITEST Driver B",
            category = "Local",
            jobIds = jobIds
        });
        sheetCreate.EnsureSuccessStatusCode();
        var sheet = await sheetCreate.Content.ReadFromJsonAsync<TripSheetDto>();

        // Driver A (different person) tries to depart driver B's trip
        var response = await driverA.PostAsync($"/api/tripsheets/{sheet!.TripSheetId}/depart", null);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    // ---- Return -----------------------------------------------------------

    [Fact]
    public async Task ReturnTripSheet_AsDispatcher_Returns200()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 1);

        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        // Depart first
        await dispatcher.PostAsync($"/api/tripsheets/{sheet!.TripSheetId}/depart", null);

        // Return
        var response = await dispatcher.PostAsync($"/api/tripsheets/{sheet.TripSheetId}/return", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var returned = await response.Content.ReadFromJsonAsync<TripSheetDto>();
        Assert.Equal(2, returned!.Status); // Returned
    }

    // ---- Complete ---------------------------------------------------------

    [Fact]
    public async Task CompleteTripSheet_AsDispatcher_Returns200()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 1);

        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        // Depart then Return
        await dispatcher.PostAsync($"/api/tripsheets/{sheet!.TripSheetId}/depart", null);
        await dispatcher.PostAsync($"/api/tripsheets/{sheet.TripSheetId}/return", null);

        // Complete
        var response = await dispatcher.PostAsync($"/api/tripsheets/{sheet.TripSheetId}/complete", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var completed = await response.Content.ReadFromJsonAsync<TripSheetDto>();
        Assert.Equal(3, completed!.Status); // Complete
    }

    [Fact]
    public async Task CompleteTripSheet_AsDriverOwnTrip_Returns200()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driver = await LoginAsAsync("driver@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 1);

        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        // Depart then Return (as dispatcher)
        await dispatcher.PostAsync($"/api/tripsheets/{sheet!.TripSheetId}/depart", null);
        await dispatcher.PostAsync($"/api/tripsheets/{sheet.TripSheetId}/return", null);

        // Driver completes their own trip
        var response = await driver.PostAsync($"/api/tripsheets/{sheet.TripSheetId}/complete", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // ---- Cancel -----------------------------------------------------------

    [Fact]
    public async Task CancelTripSheet_AsDispatcher_Returns200AndFreesJobs()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 2);

        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        var response = await dispatcher.PostAsync($"/api/tripsheets/{sheet!.TripSheetId}/cancel", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var cancelled = await response.Content.ReadFromJsonAsync<TripSheetDto>();
        Assert.Equal(4, cancelled!.Status); // Cancelled

        // Jobs back in queue
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        foreach (var jobId in jobIds)
        {
            var job = await db.Jobs.FindAsync(jobId);
            Assert.Equal(JobStatus.Pending, job!.Status);
            Assert.Null(job.TripSheetId);
        }
    }

    // ---- Delete -----------------------------------------------------------

    [Fact]
    public async Task DeleteTripSheet_AsDispatcher_Returns204()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 1);

        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        var response = await dispatcher.DeleteAsync($"/api/tripsheets/{sheet!.TripSheetId}");
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    // ---- Read -------------------------------------------------------------

    [Fact]
    public async Task GetOpenTripSheets_AsDispatcher_Returns200()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var response = await dispatcher.GetAsync("/api/tripsheets/open");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task GetTripSheetById_AsDispatcher_Returns200()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 1);

        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        var response = await dispatcher.GetAsync($"/api/tripsheets/{sheet!.TripSheetId}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var fetched = await response.Content.ReadFromJsonAsync<TripSheetDto>();
        Assert.Equal(sheet.TripSheetId, fetched!.TripSheetId);
    }

    // ---- Route Planning: Cluster -------------------------------------------

    private record ClusterStopDto(string StopId, int JobId, double Lat, double Lng, string Address);
    private record ClusterDto2(string SeedStopId, int StopCount, double CentroidLat, double CentroidLng, List<ClusterStopDto> Stops);
    private record ClusterResponseDto(double DepotLat, double DepotLng, double MaxClusterRadiusKm, List<ClusterDto2> Clusters, List<int> UngeocodedJobIds, int TotalStopCount);

    [Fact]
    public async Task RoutePlanning_Cluster_AsDispatcher_Returns200WithClusters()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 3);

        var response = await dispatcher.PostAsJsonAsync("/api/route-planning/cluster", new
        {
            jobIds = jobIds,
            depotLat = -26.2041,
            depotLng = 28.0473,
            maxClusterRadiusKm = 15.0
        });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var clusterResp = await response.Content.ReadFromJsonAsync<ClusterResponseDto>();
        Assert.NotNull(clusterResp);
        Assert.Equal(3, clusterResp.TotalStopCount);
        Assert.Equal(-26.2041, clusterResp.DepotLat);
        Assert.Equal(28.0473, clusterResp.DepotLng);
        Assert.Equal(15.0, clusterResp.MaxClusterRadiusKm);
        // All 3 jobs should be in clusters (they have coordinates from seeding)
        Assert.Equal(3, clusterResp.Clusters.Sum(c => c.StopCount));
        Assert.Empty(clusterResp.UngeocodedJobIds);
    }

    [Fact]
    public async Task RoutePlanning_Cluster_AsDriver_Returns403()
    {
        var driver = await LoginAsAsync("driver@dispatchtrack.local");

        var response = await driver.PostAsJsonAsync("/api/route-planning/cluster", new
        {
            jobIds = new List<int> { 1 },
            depotLat = -26.2041,
            depotLng = 28.0473
        });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task RoutePlanning_Cluster_EmptyJobIds_ReturnsClustersForAllPending()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        await SeedPendingJobsAsync(dispatcher, 2);

        var response = await dispatcher.PostAsJsonAsync("/api/route-planning/cluster", new
        {
            jobIds = new List<int>(),
            depotLat = -26.2041,
            depotLng = 28.0473
        });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var clusterResp = await response.Content.ReadFromJsonAsync<ClusterResponseDto>();
        Assert.NotNull(clusterResp);
        Assert.True(clusterResp.TotalStopCount >= 2, $"Expected at least 2 pending jobs, got {clusterResp.TotalStopCount}");
    }

    // ---- Route Planning: Optimize ------------------------------------------

    private record OrderedStopDto2(int Sequence, long TripSheetItemId, int JobId, int StopNumber);
    private record OptimizeResponseDto(long TripSheetId, List<OrderedStopDto2> OrderedStops);

    [Fact]
    public async Task RoutePlanning_Optimize_AsDispatcher_ReordersStops()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 3);

        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        // Record original stop numbers
        var originalStopNumbers = sheet!.Items.OrderBy(i => i.StopNumber).Select(i => i.StopNumber).ToList();
        Assert.Equal(new[] { 1, 2, 3 }, originalStopNumbers);

        var response = await dispatcher.PostAsync($"/api/tripsheets/{sheet.TripSheetId}/optimize", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var optimizeResp = await response.Content.ReadFromJsonAsync<OptimizeResponseDto>();
        Assert.NotNull(optimizeResp);
        Assert.Equal(3, optimizeResp.OrderedStops.Count);

        // All stops should be present with unique sequence numbers
        var sequences = optimizeResp.OrderedStops.Select(o => o.Sequence).OrderBy(s => s).ToList();
        Assert.Equal(new[] { 1, 2, 3 }, sequences);

        var jobIdsInOrder = optimizeResp.OrderedStops.OrderBy(o => o.Sequence).Select(o => o.JobId).ToList();
        Assert.Equal(jobIds.Count, jobIdsInOrder.Distinct().Count());
    }

    [Fact]
    public async Task RoutePlanning_Optimize_NonCreatedTripSheet_Returns400()
    {
        var dispatcher = await LoginAsAsync("dispatcher@dispatchtrack.local");
        var driverId = await GetDriverIdByEmailAsync(dispatcher, "driver@dispatchtrack.local");
        var jobIds = await SeedPendingJobsAsync(dispatcher, 1);

        var createResp = await dispatcher.PostAsJsonAsync("/api/tripsheets", new
        {
            tripNumber = $"ITEST-{Guid.NewGuid():N}",
            driverId,
            driverName = "John Doe (Driver)",
            category = "Local",
            jobIds = jobIds
        });
        createResp.EnsureSuccessStatusCode();
        var sheet = await createResp.Content.ReadFromJsonAsync<TripSheetDto>();

        // Depart first (moves to InProgress)
        await dispatcher.PostAsync($"/api/tripsheets/{sheet!.TripSheetId}/depart", null);

        // Optimize should fail because it's not in Created status
        var response = await dispatcher.PostAsync($"/api/tripsheets/{sheet.TripSheetId}/optimize", null);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
