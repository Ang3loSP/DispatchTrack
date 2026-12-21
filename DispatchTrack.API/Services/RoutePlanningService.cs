using System.Collections.Generic;
using System.Linq;

namespace DispatchTrack.Api.Services;

public interface IRoutePlanningService
{
    (List<Cluster> Clusters, List<string> UngeocodedStopIds) Cluster(
        List<Stop> stops,
        double depotLat,
        double depotLng,
        double maxClusterRadiusKm = 15.0);

    List<Stop> SequenceFromDepot(
        List<Stop> stops,
        double depotLat,
        double depotLng);

    double HaversineKm(double lat1, double lng1, double lat2, double lng2);
}

/// <summary>
/// A stop with coordinates.
/// </summary>
public record Stop(double Lat, double Lng, string Id);

/// <summary>
/// One cluster of stops with a centroid.
/// </summary>
public record Cluster(string SeedStopId, List<Stop> Stops, double CentroidLat, double CentroidLng);

/// <summary>
/// Route planning algorithms ported from PMDOnline's Dispatch Route Planning System.
/// Pure computation — no database access. Callers pass in stop coordinates and receive
/// clusters (groups) and sequenced stop orders.
///
/// Clustering: greedy seed-based nearest-neighbour using Haversine distance.
///   - Pick the unassigned stop closest to the depot as a new cluster seed.
///   - Add all unassigned stops within maxClusterRadiusKm of any cluster member.
///   - Repeat until no stops remain.
/// Sequencing: nearest-neighbour from depot within each cluster.
/// </summary>
public class RoutePlanningService : IRoutePlanningService
{
    // Earth radius in km (mean)
    private const double EarthRadiusKm = 6371.0;

    /// <summary>
    /// Haversine great-circle distance between two points in kilometres.
    /// </summary>
    public double HaversineKm(double lat1, double lng1, double lat2, double lng2)
    {
        var dLat = DegreesToRadians(lat2 - lat1);
        var dLng = DegreesToRadians(lng2 - lng1);
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                Math.Cos(DegreesToRadians(lat1)) * Math.Cos(DegreesToRadians(lat2)) *
                Math.Sin(dLng / 2) * Math.Sin(dLng / 2);
        var c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
        return EarthRadiusKm * c;
    }

    private static double DegreesToRadians(double degrees) => degrees * Math.PI / 180.0;

    /// <summary>
    /// Cluster stops into geographic groups using greedy seed-based nearest-neighbour.
    /// Stops without coordinates are returned in <see cref="UngeocodedStopIds"/>.
    /// </summary>
    public (List<Cluster> Clusters, List<string> UngeocodedStopIds) Cluster(
        List<Stop> stops,
        double depotLat,
        double depotLng,
        double maxClusterRadiusKm = 15.0)
    {
        var ungeocoded = new List<string>();
        var geocoded = new List<Stop>();
        foreach (var stop in stops)
        {
            if (double.IsNaN(stop.Lat) || double.IsNaN(stop.Lng) || (stop.Lat == 0 && stop.Lng == 0))
                ungeocoded.Add(stop.Id);
            else
                geocoded.Add(stop);
        }

        var unassigned = new HashSet<string>(geocoded.Select(s => s.Id));
        var stopsById = geocoded.ToDictionary(s => s.Id);
        var clusters = new List<Cluster>();

        while (unassigned.Count > 0)
        {
            // Seed: unassigned stop closest to depot
            string seedId = unassigned
                .Select(id => new { Id = id, Dist = HaversineKm(depotLat, depotLng, stopsById[id].Lat, stopsById[id].Lng) })
                .OrderBy(x => x.Dist)
                .First().Id;

            var clusterStops = new List<Stop>();
            var frontier = new List<string> { seedId };
            unassigned.Remove(seedId);
            clusterStops.Add(stopsById[seedId]);

            // Expand: add unassigned stops within radius of any cluster member
            while (frontier.Count > 0)
            {
                var nextFrontier = new List<string>();
                foreach (var memberId in frontier)
                {
                    var member = stopsById[memberId];
                    foreach (var candidateId in unassigned.ToList())
                    {
                        var candidate = stopsById[candidateId];
                        if (HaversineKm(member.Lat, member.Lng, candidate.Lat, candidate.Lng) <= maxClusterRadiusKm)
                        {
                            unassigned.Remove(candidateId);
                            clusterStops.Add(candidate);
                            nextFrontier.Add(candidateId);
                        }
                    }
                }
                frontier = nextFrontier;
            }

            var centroidLat = clusterStops.Average(s => s.Lat);
            var centroidLng = clusterStops.Average(s => s.Lng);
            clusters.Add(new Cluster(seedId, clusterStops, centroidLat, centroidLng));
        }

        return (clusters, ungeocoded);
    }

    /// <summary>
    /// Sequence stops within a cluster using nearest-neighbour from the depot.
    /// </summary>
    public List<Stop> SequenceFromDepot(
        List<Stop> stops,
        double depotLat,
        double depotLng)
    {
        if (stops.Count == 0) return [];

        var ordered = new List<Stop>();
        var unvisited = new HashSet<string>(stops.Select(s => s.Id));
        var stopsById = stops.ToDictionary(s => s.Id);

        // Start with the stop closest to the depot
        string currentId = unvisited
            .Select(id => new { Id = id, Dist = HaversineKm(depotLat, depotLng, stopsById[id].Lat, stopsById[id].Lng) })
            .OrderBy(x => x.Dist)
            .First().Id;

        ordered.Add(stopsById[currentId]);
        unvisited.Remove(currentId);

        while (unvisited.Count > 0)
        {
            var current = stopsById[currentId];
            string nextId = unvisited
                .Select(id => new { Id = id, Dist = HaversineKm(current.Lat, current.Lng, stopsById[id].Lat, stopsById[id].Lng) })
                .OrderBy(x => x.Dist)
                .First().Id;

            ordered.Add(stopsById[nextId]);
            unvisited.Remove(nextId);
            currentId = nextId;
        }

        return ordered;
    }
}
