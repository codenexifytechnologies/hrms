BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261205152238_EmployeeEsiChoice'
)
BEGIN
    ALTER TABLE [EmployeeSalaries] ADD [EsiApplicable] bit NOT NULL DEFAULT CAST(1 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261205152238_EmployeeEsiChoice'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261205152238_EmployeeEsiChoice', N'9.0.10');
END;

COMMIT;
GO

