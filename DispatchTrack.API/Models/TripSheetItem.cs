using System.ComponentModel.DataAnnotations;

namespace DispatchTrack.Api.Models;

public class TripSheetItem
{
    [Key]
    public long TripSheetItemId { get; set; }

    public long TripSheetId { get; set; }

    public int JobId { get; set; }

    public int StopNumber { get; set; }

    public int? NonCustomerDestinationId { get; set; }
    public int? NonTicketCustomerId { get; set; }

    [MaxLength(500)]
    public string? NonTicketDescription { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Concurrency token — bigint, auto-managed by EF Core as row version
    public long Version { get; set; }

    // Navigation
    [System.Text.Json.Serialization.JsonIgnore]
    public virtual TripSheet? TripSheet { get; set; }
    public virtual Job? Job { get; set; }
}