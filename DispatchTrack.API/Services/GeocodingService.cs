using System.Text.Json;
using DispatchTrack.Api.Data;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.Extensions.Configuration;

namespace DispatchTrack.Api.Services;

public interface IGeocodingService
{
    /// <summary>
    /// Geocode an address to latitude/longitude using TomTom, with distributed cache.
    /// </summary>
    /// <param name="address">Full address string.</param>
    /// <returns>Latitude and longitude, or null if not found / not configured.</returns>
    Task<(double Lat, double Lng)?> GeocodeAsync(string address);

    bool IsConfigured { get; }
}

/// <summary>
/// TomTom geocoding service ported from PMDOnline's GeocodingService.
/// - Cache check in distributed cache (30-day TTL) before HTTP call.
/// - TomTom API (countrySet=ZA), free tier 20k/month.
/// - 500ms delay between calls (rate limiting).
/// - No secondary fallback — Nominatim returns ZERO_RESULTS for SA addresses.
/// </summary>
public class GeocodingService : IGeocodingService
{
    private readonly IDistributedCache _cache;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly string? _apiKey;
    private DateTime _lastCallTime = DateTime.MinValue;

    public GeocodingService(
        IDistributedCache cache,
        IHttpClientFactory httpClientFactory,
        IConfiguration config)
    {
        _cache = cache;
        _httpClientFactory = httpClientFactory;
        _apiKey = config["Geocoding__TomTomApiKey"] ?? config["TomTom__ApiKey"];
    }

    public bool IsConfigured => !string.IsNullOrWhiteSpace(_apiKey);

    public async Task<(double Lat, double Lng)?> GeocodeAsync(string address)
    {
        if (string.IsNullOrWhiteSpace(address)) return null;

        var cacheKey = $"geocode:{address.Trim().ToLowerInvariant()}";

        // 1. Check distributed cache first
        var cached = await _cache.GetStringAsync(cacheKey);
        if (cached != null)
        {
            var parts = cached.Split('|');
            if (parts.Length == 2 &&
                double.TryParse(parts[0], out var lat) &&
                double.TryParse(parts[1], out var lng))
            {
                return (lat, lng);
            }
        }

        // 2. Not configured -> cannot geocode
        if (!IsConfigured) return null;

        // 3. Rate limit: 500ms delay between TomTom calls
        var now = DateTime.UtcNow;
        var elapsed = now - _lastCallTime;
        if (elapsed < TimeSpan.FromMilliseconds(500))
        {
            await Task.Delay(TimeSpan.FromMilliseconds(500) - elapsed);
        }
        _lastCallTime = DateTime.UtcNow;

        // 4. Call TomTom API
        var httpClient = _httpClientFactory.CreateClient();
        var encodedAddress = Uri.EscapeDataString(address.Trim());
        var url = $"https://api.tomtom.com/search/2/geocode/{encodedAddress}.json?key={_apiKey}&countrySet=ZA&limit=1";

        try
        {
            var response = await httpClient.GetAsync(url);
            if (!response.IsSuccessStatusCode) return null;

            var json = await response.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(json);

            if (!doc.RootElement.TryGetProperty("results", out var results) ||
                results.GetArrayLength() == 0)
            {
                return null;
            }

            var first = results[0];
            if (!first.TryGetProperty("position", out var position)) return null;

            var lat = position.GetProperty("lat").GetDouble();
            var lng = position.GetProperty("lon").GetDouble();

            // 5. Persist to cache (30-day TTL)
            await _cache.SetStringAsync(cacheKey, $"{lat}|{lng}", new DistributedCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = TimeSpan.FromDays(30)
            });

            return (lat, lng);
        }
        catch
        {
            return null;
        }
    }
}
