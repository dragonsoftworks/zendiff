package com.dragonsoftworks.zendiff.core.internal;

import org.springframework.core.io.Resource;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;

/**
 * Serves the Angular build and falls back to index.html for client routes (spring.md section 9);
 * backend paths never fall back, so they end as a ProblemDetail 404.
 */
class SpaResourceResolver extends PathResourceResolver {

    private static final String[] BACKEND = {"api/", "v3/"};

    @Override
    protected Resource getResource(String resourcePath, Resource location) throws IOException {
        for (String prefix : BACKEND) {
            if (resourcePath.startsWith(prefix)
                    || resourcePath.equals(prefix.substring(0, prefix.length() - 1))) {
                return null;
            }
        }
        Resource found = super.getResource(resourcePath, location);
        return found != null ? found : super.getResource("index.html", location);
    }
}
