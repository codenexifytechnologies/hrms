BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261129131918_PushNotifications'
)
BEGIN
    ALTER TABLE [Notifications] ADD [PushPending] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261129131918_PushNotifications'
)
BEGIN
    ALTER TABLE [MobileSessions] ADD [PushToken] varchar(512) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261129131918_PushNotifications'
)
BEGIN
    ALTER TABLE [MobileSessions] ADD [PushTokenUpdatedAtUtc] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261129131918_PushNotifications'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_Notifications_PushPending] ON [Notifications] ([PushPending]) WHERE [PushPending] = 1');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261129131918_PushNotifications'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261129131918_PushNotifications', N'9.0.10');
END;

COMMIT;
GO

