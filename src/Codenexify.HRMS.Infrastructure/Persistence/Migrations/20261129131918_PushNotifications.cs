using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Codenexify.HRMS.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class PushNotifications : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "PushPending",
                table: "Notifications",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "PushToken",
                table: "MobileSessions",
                type: "varchar(512)",
                unicode: false,
                maxLength: 512,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "PushTokenUpdatedAtUtc",
                table: "MobileSessions",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Notifications_PushPending",
                table: "Notifications",
                column: "PushPending",
                filter: "[PushPending] = 1");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Notifications_PushPending",
                table: "Notifications");

            migrationBuilder.DropColumn(
                name: "PushPending",
                table: "Notifications");

            migrationBuilder.DropColumn(
                name: "PushToken",
                table: "MobileSessions");

            migrationBuilder.DropColumn(
                name: "PushTokenUpdatedAtUtc",
                table: "MobileSessions");
        }
    }
}
