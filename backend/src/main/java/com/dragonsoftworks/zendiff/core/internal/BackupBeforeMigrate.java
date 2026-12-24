package com.dragonsoftworks.zendiff.core.internal;

import lombok.extern.slf4j.Slf4j;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfoService;
import org.springframework.boot.flyway.autoconfigure.FlywayMigrationStrategy;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;

/**
 * Backs the database up with VACUUM INTO before pending migrations run (desktop.md section 3); a
 * plain file copy would miss the WAL.
 */
@Slf4j
@Component
class BackupBeforeMigrate implements FlywayMigrationStrategy {

    private static final String JDBC_PREFIX = "jdbc:sqlite:";

    @Override
    public void migrate(Flyway flyway) {
        MigrationInfoService info = flyway.info();
        if (info.pending().length > 0 && info.applied().length > 0) {
            backup(flyway);
        }
        flyway.migrate();
    }

    static void backup(Flyway flyway) {
        Path stagingDir = null;
        Path temp = null;
        try (Connection c = flyway.getConfiguration().getDataSource().getConnection();
                PreparedStatement s = c.prepareStatement("VACUUM INTO ?")) {
            Path target = backupPath(c.getMetaData().getURL()).toAbsolutePath();
            stagingDir = createStagingDirectory(target.getParent());
            temp = stagingDir.resolve(target.getFileName());
            s.setString(1, temp.toString());
            s.execute();
            ownerOnly(temp);
            Files.move(
                    temp,
                    target,
                    StandardCopyOption.REPLACE_EXISTING,
                    StandardCopyOption.ATOMIC_MOVE);
            log.info("Backed up the database to {}", target);
        } catch (SQLException e) {
            throw new IllegalStateException("Backup before migration failed", e);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot replace the old backup", e);
        } finally {
            deleteQuietly(temp);
            deleteQuietly(stagingDir);
        }
    }

    static Path createStagingDirectory(Path parent) throws IOException {
        if (parent.getFileSystem().supportedFileAttributeViews().contains("posix")) {
            return Files.createTempDirectory(
                    parent,
                    ".backup-",
                    PosixFilePermissions.asFileAttribute(
                            PosixFilePermissions.fromString("rwx------")));
        }
        return Files.createTempDirectory(parent, ".backup-");
    }

    /** The backup holds every saved connection: owner read/write only where POSIX modes exist. */
    static void ownerOnly(Path file) throws IOException {
        if (file.getFileSystem().supportedFileAttributeViews().contains("posix")) {
            Files.setPosixFilePermissions(file, PosixFilePermissions.fromString("rw-------"));
        }
    }

    private static void deleteQuietly(Path file) {
        if (file == null) {
            return;
        }
        try {
            Files.deleteIfExists(file);
        } catch (IOException e) {
            log.warn("Cannot remove {}", file, e);
        }
    }

    /** {@code jdbc:sqlite:<file>?<params>} gives {@code <file>.bak}. */
    static Path backupPath(String url) {
        if (!url.startsWith(JDBC_PREFIX)) {
            throw new IllegalArgumentException("Not a SQLite JDBC url: " + url);
        }
        String file = url.substring(JDBC_PREFIX.length());
        int query = file.indexOf('?');
        return Path.of((query < 0 ? file : file.substring(0, query)) + ".bak");
    }
}
