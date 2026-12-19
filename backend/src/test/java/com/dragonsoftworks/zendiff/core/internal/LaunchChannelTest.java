package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.PipedInputStream;
import java.io.PipedOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

@SuppressWarnings("PMD.CloseResource") // the pipe is closed through `out`
class LaunchChannelTest {

    private static final AppProperties NO_ENV_TOKEN = new AppProperties(null);

    @Test
    void readsTheTokenFromTheFirstStdinLine() throws Exception {
        var in = new PipedInputStream();
        var out = new PipedOutputStream(in);
        var ended = new CountDownLatch(1);
        out.write("s3cret\n".getBytes(StandardCharsets.UTF_8));
        out.flush();

        var channel = new LaunchChannel(NO_ENV_TOKEN, in, ended::countDown);

        assertThat(channel.matches("s3cret")).isTrue();
        assertThat(channel.matches("other")).isFalse();
        assertThat(channel.matches(null)).isFalse();
        assertThat(ended.getCount()).isEqualTo(1);
        out.close();
    }

    @Test
    void endOfInputAfterTheTokenTriggersShutdown() throws Exception {
        var ended = new CountDownLatch(1);
        new LaunchChannel(
                NO_ENV_TOKEN,
                new ByteArrayInputStream("tok\nextra\n".getBytes(StandardCharsets.UTF_8)),
                ended::countDown);
        assertThat(ended.await(5, TimeUnit.SECONDS)).isTrue();
    }

    @Test
    void closedStdinBeforeTheTokenFailsStartup() {
        assertThatThrownBy(() ->
                        new LaunchChannel(
                                NO_ENV_TOKEN, new ByteArrayInputStream(new byte[0]), () -> {}))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void envTokenWinsAndStdinIsNotRead() {
        var channel =
                new LaunchChannel(
                        new AppProperties("dev"), new ByteArrayInputStream(new byte[0]), () -> {});
        assertThat(channel.matches("dev")).isTrue();
    }
}
