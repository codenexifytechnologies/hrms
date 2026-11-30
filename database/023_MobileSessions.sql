BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261124063939_MobileSessions'
)
BEGIN
    CREATE TABLE [MobileSessions] (
        [Id] bigint NOT NULL IDENTITY,
        [OrganizationId] int NOT NULL,
        [UserId] int NOT NULL,
        [TokenHash] varchar(64) NOT NULL,
        [PreviousTokenHash] varchar(64) NULL,
        [SecurityStamp] nvarchar(64) NOT NULL,
        [DeviceName] nvarchar(100) NULL,
        [Platform] nvarchar(20) NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [LastUsedAtUtc] datetime2 NOT NULL,
        [ExpiresAtUtc] datetime2 NOT NULL,
        [AbsoluteExpiresAtUtc] datetime2 NOT NULL,
        [RevokedAtUtc] datetime2 NULL,
        [RevokedReason] nvarchar(100) NULL,
        [LastIp] nvarchar(64) NULL,
        CONSTRAINT [PK_MobileSessions] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261124063939_MobileSessions'
)
BEGIN
    CREATE INDEX [IX_MobileSessions_OrganizationId_UserId_RevokedAtUtc] ON [MobileSessions] ([OrganizationId], [UserId], [RevokedAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261124063939_MobileSessions'
)
BEGIN
    CREATE INDEX [IX_MobileSessions_PreviousTokenHash] ON [MobileSessions] ([PreviousTokenHash]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261124063939_MobileSessions'
)
BEGIN
    CREATE UNIQUE INDEX [IX_MobileSessions_TokenHash] ON [MobileSessions] ([TokenHash]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261124063939_MobileSessions'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261124063939_MobileSessions', N'9.0.10');
END;

COMMIT;
GO

