using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Codenexify.HRMS.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class EmployeeEsiChoice : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "EsiApplicable",
                table: "EmployeeSalaries",
                type: "bit",
                nullable: false,
                defaultValue: true); // existing salaries keep ESIC on, as before
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "EsiApplicable",
                table: "EmployeeSalaries");
        }
    }
}
