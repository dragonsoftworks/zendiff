package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;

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
}
