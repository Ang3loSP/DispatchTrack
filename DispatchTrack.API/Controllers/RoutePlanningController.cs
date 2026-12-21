using DispatchTrack.Api.Data;
using DispatchTrack.Api.DTOs.Jobs;
using DispatchTrack.Api.Models;
using DispatchTrack.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DispatchTrack.Api.Controllers;

/// <summary>
/// Route planning: clustering + stop sequencing (ported from PMDOnline's Dispatch Route Planning System).
/// Pure computation endpoints — no database writes.
/// </summary>
[ApiController]
[Route("api/route-planning")]
[Authorize]
public class RoutePlanningController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IRoutePlanningService _routePlanning;

    public RoutePlanningController(AppDbContext context, IRoutePlanningService routePlanning)
    {
        _context = context;
        _routePlanning = routePlanning;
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

    /// <summary>
    /// Cluster pending jobs into geographic groups and sequence each cluster from the depot.
    /// Returns clusters (groups) with sequenced stops, plus any jobs missing coordinates.
    /// </summary>
    [HttpPost("cluster")]
    [Authorize(Roles = "Admin,Dispatcher")]
    public async Task<ActionResult<ClusterResponse>> Cluster(
        [FromBody] ClusterRequest request)
    {
        var depotLat = request.DepotLat;
        var depotLng = request.DepotLng;

        // Load pending jobs with coordinates
        var jobs = await _context.Jobs
            .Where(j => j.Status == JobStatus.Pending && j.TripSheetId == null)
            .ToListAsync();

        if (request.JobIds?.Count > 0)
        {
            jobs = jobs.Where(j => request.JobIds.Contains(j.Id)).ToList();
        }

        var stops = jobs.Select(j => new Stop(
            j.DropoffLat,
            j.DropoffLng,
            j.Id.ToString())).ToList();

        var (clusters, ungeocodedStopIds) = _routePlanning.Cluster(
            stops, depotLat, depotLng, request.MaxClusterRadiusKm);

        var ungeocodedJobIds = ungeocodedStopIds
            .Select(id => int.Parse(id))
            .ToHashSet();

        var response = new ClusterResponse
        {
            DepotLat = depotLat,
            DepotLng = depotLng,
            MaxClusterRadiusKm = request.MaxClusterRadiusKm,
            Clusters = clusters.Select(c => new ClusterDto
            {
                SeedStopId = c.SeedStopId,
                StopCount = c.Stops.Count,
                CentroidLat = c.CentroidLat,
                CentroidLng = c.CentroidLng,
                Stops = c.Stops.Select(s => new StopDto
                {
                    StopId = s.Id,
                    JobId = int.Parse(s.Id),
                    Lat = s.Lat,
                    Lng = s.Lng,
                    Address = jobs.FirstOrDefault(j => j.Id.ToString() == s.Id)?.DropoffAddress ?? string.Empty
                }).OrderBy(s => s.StopId).ToList()
            }).ToList(),
            UngeocodedJobIds = ungeocodedJobIds.OrderBy(id => id).ToList(),
            TotalStopCount = stops.Count
        };

        return Ok(response);
    }

    /// <summary>
    /// Sequence stops within a single cluster from the depot using nearest-neighbour.
    /// </summary>
    [HttpPost("sequence")]
    [Authorize(Roles = "Admin,Dispatcher")]
    public ActionResult<RouteSequenceResponse> Sequence([FromBody] SequenceRequest request)
    {
        var stops = request.Stops.Select(s => new Stop(s.Lat, s.Lng, s.StopId)).ToList();
        var ordered = _routePlanning.SequenceFromDepot(stops, request.DepotLat, request.DepotLng);

        var response = new RouteSequenceResponse
        {
            OrderedStops = ordered.Select((s, index) => new RouteSequenceStop
            {
                Sequence = index + 1,
                StopId = s.Id,
                JobId = int.Parse(s.Id),
                Lat = s.Lat,
                Lng = s.Lng
            }).ToList()
        };

        return Ok(response);
    }

    /// <summary>
    /// Haversine distance between two points (utility for clients).
    /// </summary>
    [HttpGet("distance")]
    public ActionResult<double> Distance(double lat1, double lng1, double lat2, double lng2)
    {
        return Ok(_routePlanning.HaversineKm(lat1, lng1, lat2, lng2));
    }
}

public record ClusterRequest(
    List<int>? JobIds,
    double DepotLat,
    double DepotLng,
    double MaxClusterRadiusKm = 15.0);

public record SequenceRequest(
    List<StopInput> Stops,
    double DepotLat,
    double DepotLng);

public record StopInput(string StopId, double Lat, double Lng);

public class ClusterResponse
{
    public double DepotLat { get; init; }
    public double DepotLng { get; init; }
    public double MaxClusterRadiusKm { get; init; }
    public List<ClusterDto> Clusters { get; init; } = [];
    public List<int> UngeocodedJobIds { get; init; } = [];
    public int TotalStopCount { get; init; }
}

public class ClusterDto
{
    public string SeedStopId { get; init; } = string.Empty;
    public int StopCount { get; init; }
    public double CentroidLat { get; init; }
    public double CentroidLng { get; init; }
    public List<StopDto> Stops { get; init; } = [];
}

public class StopDto
{
    public string StopId { get; init; } = string.Empty;
    public int JobId { get; init; }
    public double Lat { get; init; }
    public double Lng { get; init; }
    public string Address { get; init; } = string.Empty;
}

public class RouteSequenceResponse
{
    public List<RouteSequenceStop> OrderedStops { get; init; } = [];
}

public class RouteSequenceStop
{
    public int Sequence { get; init; }
    public string StopId { get; init; } = string.Empty;
    public int JobId { get; init; }
    public double Lat { get; init; }
    public double Lng { get; init; }
}
