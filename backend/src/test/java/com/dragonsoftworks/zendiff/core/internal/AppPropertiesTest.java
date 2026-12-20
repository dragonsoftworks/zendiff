package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class AppPropertiesTest {

    @Test
    void toStringHidesTheLaunchToken() {
        assertThat(new AppProperties("s3cret-launch").toString())
                .doesNotContain("s3cret-launch")
                .contains("***");
    }

    @Test
    void toStringSaysWhenTheTokenIsUnset() {
        assertThat(new AppProperties(null).toString()).contains("unset");
    }
}
