using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DispatchTrack.API.Migrations;

public partial class FixTripSheetVersionBigInt : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("ALTER TABLE \"TripSheets\" ALTER COLUMN \"Version\" TYPE bigint USING NULL::bigint;");
        migrationBuilder.Sql("ALTER TABLE \"TripSheetItems\" ALTER COLUMN \"Version\" TYPE bigint USING NULL::bigint;");
        migrationBuilder.Sql("UPDATE \"TripSheets\" SET \"Version\" = 0 WHERE \"Version\" IS NULL;");
        migrationBuilder.Sql("UPDATE \"TripSheetItems\" SET \"Version\" = 0 WHERE \"Version\" IS NULL;");
        migrationBuilder.Sql("ALTER TABLE \"TripSheets\" ALTER COLUMN \"Version\" SET NOT NULL;");
        migrationBuilder.Sql("ALTER TABLE \"TripSheetItems\" ALTER COLUMN \"Version\" SET NOT NULL;");
        migrationBuilder.Sql("ALTER TABLE \"TripSheets\" ALTER COLUMN \"Version\" SET DEFAULT 0;");
        migrationBuilder.Sql("ALTER TABLE \"TripSheetItems\" ALTER COLUMN \"Version\" SET DEFAULT 0;");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("ALTER TABLE \"TripSheets\" ALTER COLUMN \"Version\" DROP DEFAULT;");
        migrationBuilder.Sql("ALTER TABLE \"TripSheetItems\" ALTER COLUMN \"Version\" DROP DEFAULT;");
        migrationBuilder.Sql("ALTER TABLE \"TripSheets\" ALTER COLUMN \"Version\" DROP NOT NULL;");
        migrationBuilder.Sql("ALTER TABLE \"TripSheetItems\" ALTER COLUMN \"Version\" DROP NOT NULL;");
        migrationBuilder.Sql("ALTER TABLE \"TripSheets\" ALTER COLUMN \"Version\" TYPE bytea USING NULL::bytea;");
        migrationBuilder.Sql("ALTER TABLE \"TripSheetItems\" ALTER COLUMN \"Version\" TYPE bytea USING NULL::bytea;");
    }
}
