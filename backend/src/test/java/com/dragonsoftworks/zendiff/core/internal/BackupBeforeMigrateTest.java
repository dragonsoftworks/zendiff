package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermission;
import java.util.stream.Stream;

class BackupBeforeMigrateTest {

    @TempDir Path tmp;

    @Test
    void backsUpWhenTheDataDirHasAnApostrophe() throws Exception {
        Path dir = Files.createDirectory(tmp.resolve("o'brien's data"));
        Path db = dir.resolve("app.db");
        Flyway flyway =
                Flyway.configure()
                        .dataSource("jdbc:sqlite:" + db + "?journal_mode=WAL", null, null)
                        .locations("classpath:db/migration")
                        .load();
        flyway.migrate();

        BackupBeforeMigrate.backup(flyway);

        assertThat(dir.resolve("app.db.bak")).isNotEmptyFile();
    }

    @Test
    void migrateBacksUpOnlyWhenApplyingOnTopOfExistingMigrations() throws Exception {
        Path migrations = Files.createDirectory(tmp.resolve("migrations"));
        Files.writeString(migrations.resolve("V1__init.sql"), "CREATE TABLE one (id INTEGER);");
        Path db = tmp.resolve("app.db");
        Path bak = tmp.resolve("app.db.bak");
        var strategy = new BackupBeforeMigrate();

        Flyway first =
                Flyway.configure()
                        .dataSource("jdbc:sqlite:" + db, null, null)
                        .locations("filesystem:" + migrations)
                        .load();
        strategy.migrate(first);
        assertThat(bak).doesNotExist();

        Files.writeString(migrations.resolve("V2__more.sql"), "CREATE TABLE two (id INTEGER);");
        Flyway second =
                Flyway.configure()
                        .dataSource("jdbc:sqlite:" + db, null, null)
                        .locations("filesystem:" + migrations)
                        .load();
        strategy.migrate(second);
        assertThat(bak).isNotEmptyFile();
        assertThat(second.info().applied()).hasSize(2);
    }

    @Test
    void backupPathDropsQueryParametersAndHandlesPlainUrl() {
        assertThat(BackupBeforeMigrate.backupPath("jdbc:sqlite:/tmp/app.db"))
                .isEqualTo(Path.of("/tmp/app.db.bak"));
        assertThat(BackupBeforeMigrate.backupPath("jdbc:sqlite:/tmp/app.db?journal_mode=WAL"))
                .isEqualTo(Path.of("/tmp/app.db.bak"));
    }

    @Test
    void backupFailsWhenOldBackupCannotBeDeleted() throws Exception {
        Path db = tmp.resolve("blocked.db");
        Path bak = Files.createDirectory(tmp.resolve("blocked.db.bak"));
        Files.writeString(bak.resolve("keep"), "x");
        Flyway flyway =
                Flyway.configure()
                        .dataSource("jdbc:sqlite:" + db, null, null)
                        .locations("classpath:db/migration")
                        .load();
        flyway.migrate();

        assertThatThrownBy(() -> BackupBeforeMigrate.backup(flyway))
                .isInstanceOf(UncheckedIOException.class);
    }

    @Test
    void failedVacuumKeepsTheOldBackup() throws Exception {
        Path db = tmp.resolve("keep.db");
        Path bak = tmp.resolve("keep.db.bak");
        Files.writeString(bak, "old backup");
        Flyway flyway =
                Flyway.configure()
                        .dataSource("jdbc:sqlite:" + db, null, null)
                        .locations("classpath:db/migration")
                        .load();
        flyway.migrate();
        // Close the database by writing garbage so VACUUM INTO fails
        Files.writeString(db, "not a sqlite database");

        assertThatThrownBy(() -> BackupBeforeMigrate.backup(flyway))
                .isInstanceOfAny(IllegalStateException.class, UncheckedIOException.class);

        assertThat(bak).hasContent("old backup");
        try (Stream<Path> entries = Files.list(tmp)) {
            assertThat(entries.map(p -> p.getFileName().toString()))
                    .noneMatch(name -> name.startsWith(".backup-"));
        }
    }

    @Test
    void stagingDirectoryIsOwnerOnly() throws Exception {
        Path staging = BackupBeforeMigrate.createStagingDirectory(tmp);
        try {
            assertThat(Files.getPosixFilePermissions(staging))
                    .containsExactlyInAnyOrder(
                            PosixFilePermission.OWNER_READ,
                            PosixFilePermission.OWNER_WRITE,
                            PosixFilePermission.OWNER_EXECUTE);
        } finally {
            Files.deleteIfExists(staging);
        }
    }

    @Test
    void successfulBackupReplacesTheOldOneAndLeavesNoTempFile() throws Exception {
        Path db = tmp.resolve("swap.db");
        Path bak = tmp.resolve("swap.db.bak");
        Files.writeString(bak, "old backup");
        Flyway flyway =
                Flyway.configure()
                        .dataSource("jdbc:sqlite:" + db, null, null)
                        .locations("classpath:db/migration")
                        .load();
        flyway.migrate();

        BackupBeforeMigrate.backup(flyway);

        assertThat(bak).isNotEmptyFile();
        assertThat(Files.readAllBytes(bak)).isNotEqualTo("old backup".getBytes());
        try (Stream<Path> entries = Files.list(tmp)) {
            assertThat(entries.map(p -> p.getFileName().toString()))
                    .noneMatch(name -> name.startsWith(".backup-"));
        }
    }

    @Test
    void backupPathRejectsANonSqliteUrl() {
        assertThatThrownBy(() -> BackupBeforeMigrate.backupPath("jdbc:h2:mem:x"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void backupIsOwnerReadWriteOnly() throws Exception {
        Path db = tmp.resolve("perm.db");
        Flyway flyway =
                Flyway.configure()
                        .dataSource("jdbc:sqlite:" + db, null, null)
                        .locations("classpath:db/migration")
                        .load();
        flyway.migrate();

        BackupBeforeMigrate.backup(flyway);

        assertThat(Files.getPosixFilePermissions(tmp.resolve("perm.db.bak")))
                .containsExactlyInAnyOrder(
                        PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE);
    }
}
