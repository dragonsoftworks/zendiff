package com.dragonsoftworks.zendiff.core.internal;

import lombok.extern.slf4j.Slf4j;

import org.flywaydb.core.Flyway;
import org.springframework.boot.flyway.autoconfigure.FlywayMigrationStrategy;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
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

    @Override
    public void migrate(Flyway flyway) {
        var info = flyway.info();
        if (info.pending().length > 0 && info.applied().length > 0) {
            backup(flyway);
        }
        flyway.migrate();
    }

    static void backup(Flyway flyway) {
        try (Connection c = flyway.getConfiguration().getDataSource().getConnection();
                PreparedStatement s = c.prepareStatement("VACUUM INTO ?")) {
            Path target = backupPath(c.getMetaData().getURL());
            Files.deleteIfExists(target);
            s.setString(1, target.toString());
            s.execute();
            log.info("Backed up the database to {}", target);
        } catch (SQLException e) {
            throw new IllegalStateException("Backup before migration failed", e);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot delete the old backup", e);
        }
    }

    /** {@code jdbc:sqlite:<file>?<params>} gives {@code <file>.bak}. */
    static Path backupPath(String url) {
        String file = url.substring("jdbc:sqlite:".length());
        int query = file.indexOf('?');
        return Path.of((query < 0 ? file : file.substring(0, query)) + ".bak");
    }
}
