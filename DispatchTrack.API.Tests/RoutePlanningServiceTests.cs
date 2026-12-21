using DispatchTrack.Api.Services;

namespace DispatchTrack.API.Tests;

public class RoutePlanningServiceTests
{
    private static readonly RoutePlanningService Svc = new();

    // Johannesburg-area coordinates (approx)
    private const double DepotLat = -26.2041;
    private const double DepotLng = 28.0473;

    [Fact]
    public void Haversine_Distance_SanityCheck()
    {
        // Johannesburg to Pretoria approx 50 km
        var d = Svc.HaversineKm(-26.2041, 28.0473, -25.7461, 28.1881);
        Assert.InRange(d, 40, 60);
    }

    [Fact]
    public void Haversine_SamePoint_ReturnsZero()
    {
        var d = Svc.HaversineKm(DepotLat, DepotLng, DepotLat, DepotLng);
        Assert.Equal(0, d, 3);
    }

    [Fact]
    public void Cluster_EmptyStops_ReturnsNoClusters()
    {
        var (clusters, ungeocoded) = Svc.Cluster([], DepotLat, DepotLng);
        Assert.Empty(clusters);
        Assert.Empty(ungeocoded);
    }

    [Fact]
    public void Cluster_SingleStop_OneCluster()
    {
        var stops = new List<Stop>
        {
            new(-26.20, 28.05, "stop1")
        };
        var (clusters, ungeocoded) = Svc.Cluster(stops, DepotLat, DepotLng);
        Assert.Single(clusters);
        Assert.Single(clusters[0].Stops);
        Assert.Empty(ungeocoded);
    }

    [Fact]
    public void Cluster_StopsWithoutCoords_GoToUngeocoded()
    {
        var stops = new List<Stop>
        {
            new(-26.20, 28.05, "stop1"),
            new(0, 0, "stop2"),        // missing coords
            new(double.NaN, double.NaN, "stop3") // missing coords
        };
        var (clusters, ungeocoded) = Svc.Cluster(stops, DepotLat, DepotLng);
        Assert.Single(clusters);
        Assert.Equal(2, ungeocoded.Count);
        Assert.Contains("stop2", ungeocoded);
        Assert.Contains("stop3", ungeocoded);
    }

    [Fact]
    public void Cluster_FarApartStops_SeparateClusters()
    {
        // Two stops 100 km apart — should form separate clusters with 15 km radius
        var stops = new List<Stop>
        {
            new(-26.20, 28.05, "near1"),   // near depot
            new(-26.20, 28.05 + 1.0, "far1")  // ~111 km east
        };
        var (clusters, ungeocoded) = Svc.Cluster(stops, DepotLat, DepotLng, 15.0);
        Assert.Equal(2, clusters.Count);
        Assert.Empty(ungeocoded);
    }

    [Fact]
    public void Cluster_CloseStops_SameCluster()
    {
        // Two stops 5 km apart — same cluster with 15 km radius
        var stops = new List<Stop>
        {
            new(-26.20, 28.05, "stop1"),
            new(-26.20, 28.05 + 0.05, "stop2")  // ~5.5 km east
        };
        var (clusters, ungeocoded) = Svc.Cluster(stops, DepotLat, DepotLng, 15.0);
        Assert.Single(clusters);
        Assert.Equal(2, clusters[0].Stops.Count);
        Assert.Empty(ungeocoded);
    }

    [Fact]
    public void SequenceFromDepot_Empty_ReturnsEmpty()
    {
        var ordered = Svc.SequenceFromDepot([], DepotLat, DepotLng);
        Assert.Empty(ordered);
    }

    [Fact]
    public void SequenceFromDepot_SingleStop_ReturnsThatStop()
    {
        var stops = new List<Stop>
        {
            new(-26.20, 28.05, "stop1")
        };
        var ordered = Svc.SequenceFromDepot(stops, DepotLat, DepotLng);
        Assert.Single(ordered);
        Assert.Equal("stop1", ordered[0].Id);
    }

    [Fact]
    public void SequenceFromDepot_OrdersByNearestNeighbour()
    {
        // Three stops: A close to depot, B medium, C far
        // Nearest-neighbour should start at A, then go to nearest of B/C, then the last
        var stops = new List<Stop>
        {
            new(-26.25, 28.05, "far"),    // ~5.5 km south of depot
            new(-26.20, 28.05, "close"),  // ~0.4 km south of depot
            new(-26.22, 28.05, "mid")     // ~2.2 km south of depot
        };
        var ordered = Svc.SequenceFromDepot(stops, DepotLat, DepotLng);
        Assert.Equal(3, ordered.Count);
        // First stop should be closest to depot
        Assert.Equal("close", ordered[0].Id);
        // Last stop should be farthest
        Assert.Equal("far", ordered[^1].Id);
    }

    [Fact]
    public void SequenceFromDepot_PreservesAllStops()
    {
        var stops = new List<Stop>
        {
            new(-26.20, 28.05, "a"),
            new(-26.21, 28.06, "b"),
            new(-26.22, 28.07, "c")
        };
        var ordered = Svc.SequenceFromDepot(stops, DepotLat, DepotLng);
        Assert.Equal(3, ordered.Count);
        var ids = ordered.Select(s => s.Id).ToHashSet();
        Assert.Equal(new[] { "a", "b", "c" }, ids);
    }
}
