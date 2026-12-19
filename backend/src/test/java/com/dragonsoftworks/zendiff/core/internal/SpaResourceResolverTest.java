package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;

import java.io.IOException;

class SpaResourceResolverTest {

    private final SpaResourceResolver resolver = new SpaResourceResolver();
    private final Resource location = new ClassPathResource("static/");

    @Test
    void bareAndSlashedBackendPrefixesNeverFallBackToIndex() throws IOException {
        for (String path : new String[] {"api", "api/x", "v3", "v3/api-docs"}) {
            assertThat(resolver.getResource(path, location)).as(path).isNull();
        }
    }
}
