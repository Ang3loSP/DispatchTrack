using DispatchTrack.Api.Data.DAL;
using DispatchTrack.Api.Models;
using DispatchTrack.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Distributed;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace DispatchTrack.Api.Controllers;

[ApiController]
[Route("api/tripsheets")]
[Authorize]
public class TripSheetsController : ControllerBase
{
    private readonly ITripSheetService _tripSheetService;
    private readonly ITripSheetDAL _tripSheetDAL;
    private readonly IRoutePlanningService _routePlanningService;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IDistributedCache _cache;

    public TripSheetsController(
        ITripSheetService tripSheetService,
        ITripSheetDAL tripSheetDAL,
        IRoutePlanningService routePlanningService,
        IHttpClientFactory httpClientFactory,
        IDistributedCache cache)
    {
        _tripSheetService = tripSheetService;
        _tripSheetDAL = tripSheetDAL;
        _routePlanningService = routePlanningService;
        _httpClientFactory = httpClientFactory;
        _cache = cache;
    }

    private int CurrentUserId
    {
        get
        {
            var claim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier) ?? User.FindFirst("sub");
            if (claim == null || !int.TryParse(claim.Value, out var userId))
                throw new UnauthorizedAccessException("Unable to determine current user.");
            return userId;
        }
    }

    private int? CurrentDriverId
    {
        get
        {
            var claim = User.FindFirst("driverId");
            if (claim == null || !int.TryParse(claim.Value, out var driverId))
                return null;
            return driverId;
        }
    }

    private bool IsAdminOrDispatcher
    {
        get
        {
            var role = User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
            return role == "Admin" || role == "Dispatcher";
        }
    }

    // GET endpoints (existing)
    [HttpGet("open")]
    public async Task<ActionResult<List<TripSheet>>> GetOpen()
    {
        var tripSheets = await _tripSheetService.GetOpenTripSheetsAsync();
        return Ok(tripSheets);
    }

    [HttpGet("{id:long}")]
    public async Task<ActionResult<TripSheet>> GetById(long id)
    {
        var tripSheet = await _tripSheetService.GetTripSheetAsync(id);
        if (tripSheet == null) return NotFound();
        return Ok(tripSheet);
    }

    [HttpGet("driver/{driverId:int}")]
    public async Task<ActionResult<List<TripSheet>>> GetByDriver(int driverId)
    {
        var tripSheets = await _tripSheetService.GetDriverTripSheetsAsync(driverId);
        return Ok(tripSheets);
    }

    // POST /api/tripsheets — Admin, Dispatcher only
    [HttpPost]
    [Authorize(Roles = "Admin,Dispatcher")]
    public async Task<ActionResult<TripSheet>> Create([FromBody] CreateTripSheetRequest request)
    {
        var tripSheet = await _tripSheetService.CreateTripSheetAsync(
            request.TripNumber,
            request.DriverId,
            request.DriverName,
            request.Category,
            CurrentUserId,
            request.JobIds);

        if (tripSheet == null)
            return BadRequest(new { error = "Failed to create trip sheet. Verify trip number is unique and all jobs are in the dispatch queue." });

        return Ok(tripSheet);
    }

    // POST /api/tripsheets/{id}/jobs — Admin, Dispatcher only
    [HttpPost("{id:long}/jobs")]
    [Authorize(Roles = "Admin,Dispatcher")]
    public async Task<ActionResult<TripSheet>> AddJobs(long id, [FromBody] AddJobsToTripSheetRequest request)
    {
        var tripSheet = await _tripSheetService.AddJobsToTripSheetAsync(id, request.JobIds, CurrentUserId);
        if (tripSheet == null)
            return BadRequest(new { error = "Failed to add jobs. Trip sheet must be in Created status and all jobs must be in the dispatch queue." });

        return Ok(tripSheet);
    }

    // DELETE /api/tripsheets/{tripSheetId}/jobs/{jobId} — Admin, Dispatcher only
    [HttpDelete("{tripSheetId:long}/jobs/{jobId:int}")]
    [Authorize(Roles = "Admin,Dispatcher")]
    public async Task<ActionResult<TripSheet>> RemoveJob(long tripSheetId, int jobId)
    {
        var tripSheet = await _tripSheetService.RemoveJobFromTripSheetAsync(tripSheetId, jobId, CurrentUserId);
        if (tripSheet == null)
            return BadRequest(new { error = "Failed to remove job. Trip sheet must be in Created status and contain the job." });

        return Ok(tripSheet);
    }

    // PATCH /api/tripsheets/{id}/reorder — Admin, Dispatcher only
    [HttpPatch("{id:long}/reorder")]
    [Authorize(Roles = "Admin,Dispatcher")]
    public async Task<ActionResult<TripSheet>> ReorderStops(long id, [FromBody] Dictionary<long, int> itemIdToStopNumber)
    {
        var tripSheet = await _tripSheetService.ReorderStopsAsync(id, itemIdToStopNumber);
        if (tripSheet == null)
            return BadRequest(new { error = "Failed to reorder stops. Trip sheet must be in Created status." });

        return Ok(tripSheet);
    }

    // POST /api/tripsheets/{id}/depart — Admin, Dispatcher, or Driver (own trip)
    [HttpPost("{id:long}/depart")]
    public async Task<ActionResult<TripSheet>> Depart(long id)
    {
        var tripSheet = await _tripSheetService.GetTripSheetAsync(id);
        if (tripSheet == null) return NotFound();

        if (!IsAdminOrDispatcher)
        {
            var driverId = CurrentDriverId;
            if (driverId == null || tripSheet.DriverId != driverId.Value)
                return Forbid();
        }

        var result = await _tripSheetService.DepartTripSheetAsync(id);
        if (result == null)
            return BadRequest(new { error = "Failed to depart. Trip sheet must be in Created status." });

        return Ok(result);
    }

    // POST /api/tripsheets/{id}/return — Admin, Dispatcher only
    [HttpPost("{id:long}/return")]
    [Authorize(Roles = "Admin,Dispatcher")]
    public async Task<ActionResult<TripSheet>> Return(long id)
    {
        var result = await _tripSheetService.ReturnTripSheetAsync(id);
        if (result == null)
            return BadRequest(new { error = "Failed to return. Trip sheet must be in InProgress status." });

        return Ok(result);
    }

    // POST /api/tripsheets/{id}/complete — Admin, Dispatcher, or Driver (own trip)
    [HttpPost("{id:long}/complete")]
    public async Task<ActionResult<TripSheet>> Complete(long id)
    {
        var tripSheet = await _tripSheetService.GetTripSheetAsync(id);
        if (tripSheet == null) return NotFound();

        if (!IsAdminOrDispatcher)
        {
            var driverId = CurrentDriverId;
            if (driverId == null || tripSheet.DriverId != driverId.Value)
                return Forbid();
        }

        var result = await _tripSheetService.CompleteTripSheetAsync(id);
        if (result == null)
            return BadRequest(new { error = "Failed to complete. Trip sheet must be in Returned status." });

        return Ok(result);
    }

    // POST /api/tripsheets/{id}/cancel — Admin, Dispatcher only
    [HttpPost("{id:long}/cancel")]
    [Authorize(Roles = "Admin,Dispatcher")]
    public async Task<ActionResult<TripSheet>> Cancel(long id)
    {
        var result = await _tripSheetService.CancelTripSheetAsync(id, CurrentUserId);
        if (result == null)
            return BadRequest(new { error = "Failed to cancel. Trip sheet may already be terminal." });

        return Ok(result);
    }

    // DELETE /api/tripsheets/{id} — Admin, Dispatcher only
    [HttpDelete("{id:long}")]
    [Authorize(Roles = "Admin,Dispatcher")]
    public async Task<ActionResult> Delete(long id)
    {
        var deleted = await _tripSheetService.DeleteTripSheetAsync(id, CurrentUserId);
        if (!deleted)
            return BadRequest(new { error = "Failed to delete. Trip sheet must be in Created status." });

        return NoContent();
    }

    // GET /api/tripsheets/{id}/route — OSRM road route geometry + Redis 24h cache
    [HttpGet("{id:long}/route")]
    public async Task<ActionResult<RouteResponse>> GetRoute(long id)
    {
        var tripSheet = await _tripSheetService.GetTripSheetAsync(id);
        if (tripSheet == null) return NotFound();

        var items = tripSheet.Items.OrderBy(i => i.StopNumber).ToList();
        if (items.Count == 0)
            return Ok(new RouteResponse { DistanceMeters = 0, DurationSeconds = 0, Geometry = "{}", Waypoints = [] });

        // Check for missing coordinates
        var missingCoords = items.Where(i => i.Job == null ||
            double.IsNaN(i.Job.DropoffLat) || double.IsNaN(i.Job.DropoffLng))
            .ToList();
        if (missingCoords.Count > 0)
            return BadRequest(new { error = "Some stops are missing coordinates. Geocode them first." });

        // Use dropoff coordinates as waypoints (delivery destination)
        var waypoints = items.Select(i => new WaypointDto
        {
            StopNumber = i.StopNumber,
            JobId = i.JobId,
            Lat = i.Job!.DropoffLat,
            Lng = i.Job!.DropoffLng
        }).ToList();

        // OSRM expects lng,lat order
        var coordString = string.Join(";", waypoints.Select(w => $"{w.Lng},{w.Lat}"));

        var cacheKey = $"route:{id}:{coordString}";
        var cached = await _cache.GetStringAsync(cacheKey);
        if (cached != null)
        {
            var cachedRoute = JsonSerializer.Deserialize<RouteResponse>(cached);
            if (cachedRoute != null) return Ok(cachedRoute);
        }

        var osrmUrl = $"https://router.project-osrm.org/route/v1/driving/{coordString}?overview=full&geometries=geojson";
        var httpClient = _httpClientFactory.CreateClient();
        httpClient.DefaultRequestHeaders.Add("User-Agent", "DispatchTrack/1.0");

        var osrmResponse = await httpClient.GetAsync(osrmUrl);
        if (!osrmResponse.IsSuccessStatusCode)
            return StatusCode((int)osrmResponse.StatusCode, new { error = "OSRM routing service unavailable." });

        var osrmJson = await osrmResponse.Content.ReadAsStringAsync();
        var osrmDoc = JsonDocument.Parse(osrmJson);

        if (!osrmDoc.RootElement.TryGetProperty("routes", out var routes) || routes.GetArrayLength() == 0)
            return BadRequest(new { error = "OSRM could not find a route." });

        var route = routes[0];
        var distanceMeters = route.GetProperty("distance").GetDouble();
        var durationSeconds = route.GetProperty("duration").GetDouble();

        string geometry;
        if (route.TryGetProperty("geometry", out var geom))
        {
            geometry = geom.GetRawText();
        }
        else
        {
            geometry = "{}";
        }

        var result = new RouteResponse
        {
            TripSheetId = id,
            DistanceMeters = distanceMeters,
            DurationSeconds = durationSeconds,
            DurationMinutes = Math.Round(durationSeconds / 60.0, 1),
            Geometry = geometry,
            Waypoints = waypoints
        };

        // Cache for 24h
        var cacheOptions = new DistributedCacheEntryOptions
        {
            AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(24)
        };
        await _cache.SetStringAsync(cacheKey, JsonSerializer.Serialize(result), cacheOptions);

        return Ok(result);
    }

    // POST /api/tripsheets/{id}/optimize — re-sequence stops using nearest-neighbour from depot
    [HttpPost("{id:long}/optimize")]
    [Authorize(Roles = "Admin,Dispatcher")]
    public async Task<ActionResult<OptimizeResponse>> Optimize(long id)
    {
        var tripSheet = await _tripSheetService.GetTripSheetAsync(id);
        if (tripSheet == null) return NotFound();

        if (tripSheet.Status != 0)
            return BadRequest(new { error = "Only trip sheets in Created status can be optimized." });

        var items = tripSheet.Items.OrderBy(i => i.StopNumber).ToList();
        if (items.Count == 0)
            return Ok(new OptimizeResponse { OrderedStops = [] });

        var missingCoords = items.Where(i => i.Job == null ||
            double.IsNaN(i.Job.DropoffLat) || double.IsNaN(i.Job.DropoffLng))
            .ToList();
        if (missingCoords.Count > 0)
            return BadRequest(new { error = "Some stops are missing coordinates. Geocode them first." });

        // Depot: use the first stop's pickup as depot origin,
        // since DispatchTrack has no dedicated depot table yet.
        var depotLat = items[0].Job!.PickupLat;
        var depotLng = items[0].Job!.PickupLng;

        var stops = items.Select(i => new Stop(
            i.Job!.DropoffLat,
            i.Job!.DropoffLng,
            i.TripSheetItemId.ToString())).ToList();

        var ordered = _routePlanningService.SequenceFromDepot(stops, depotLat, depotLng);

        // Update stop numbers in the DAL
        var itemIdToStopNumber = ordered.Select((s, index) => new
        {
            ItemId = long.Parse(s.Id),
            StopNumber = index + 1
        }).ToDictionary(x => x.ItemId, x => x.StopNumber);

        var success = await _tripSheetDAL.ReorderItemsAsync(id, itemIdToStopNumber);
        if (!success)
            return BadRequest(new { error = "Failed to save reordered stops." });

        var optimizedSheet = await _tripSheetService.GetTripSheetAsync(id);

        return Ok(new OptimizeResponse
        {
            TripSheetId = id,
            OrderedStops = optimizedSheet!.Items.OrderBy(i => i.StopNumber).Select((i, idx) => new OrderedStopDto
            {
                Sequence = idx + 1,
                TripSheetItemId = i.TripSheetItemId,
                JobId = i.JobId,
                StopNumber = i.StopNumber
            }).ToList()
        });
    }
}

public record CreateTripSheetRequest(string TripNumber, int DriverId, string DriverName, string? Category, List<int> JobIds);
public record AddJobsToTripSheetRequest(List<int> JobIds);

// --- Route geometry DTOs ---

public class RouteResponse
{
    public long TripSheetId { get; init; }
    public double DistanceMeters { get; init; }
    public double DurationSeconds { get; init; }
    public double DurationMinutes { get; init; }
    public string Geometry { get; init; } = string.Empty;
    public List<WaypointDto> Waypoints { get; init; } = [];
}

public class WaypointDto
{
    public int StopNumber { get; init; }
    public int JobId { get; init; }
    public double Lat { get; init; }
    public double Lng { get; init; }
}

// --- Optimize DTOs ---

public class OptimizeResponse
{
    public long TripSheetId { get; init; }
    public List<OrderedStopDto> OrderedStops { get; init; } = [];
}

public class OrderedStopDto
{
    public int Sequence { get; init; }
    public long TripSheetItemId { get; init; }
    public int JobId { get; init; }
    public int StopNumber { get; init; }
}
