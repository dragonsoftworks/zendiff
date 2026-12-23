package com.dragonsoftworks.zendiff.core;

import com.dragonsoftworks.zendiff.core.internal.AppProperties;
import com.dragonsoftworks.zendiff.core.internal.LaunchChannel;
import com.dragonsoftworks.zendiff.core.internal.LaunchTokenFilter;
import com.dragonsoftworks.zendiff.core.internal.SecurityConfig;

import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.security.autoconfigure.SecurityAutoConfiguration;
import org.springframework.boot.security.autoconfigure.web.servlet.SecurityFilterAutoConfiguration;
import org.springframework.boot.security.autoconfigure.web.servlet.ServletWebSecurityAutoConfiguration;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.assertj.MockMvcTester.MockMvcRequestBuilder;

/**
 * Shared {@code @WebMvcTest} slice setup: wires core's launch-token security filter chain and error
 * advice without booting the rest of the application.
 */
@TestConfiguration(proxyBeanMethods = false)
@ImportAutoConfiguration({
    SecurityAutoConfiguration.class,
    ServletWebSecurityAutoConfiguration.class,
    SecurityFilterAutoConfiguration.class
})
@Import({SecurityConfig.class, LaunchChannel.class})
@EnableConfigurationProperties(AppProperties.class)
@SuppressWarnings("PMD.InstantiableUtilityClass") // Spring instantiates @TestConfiguration
public class CoreWebSliceConfig {

    public static final String LAUNCH_TOKEN = "test-launch-token";

    /** The header carries the launch token. */
    public static final String LAUNCH_TOKEN_HEADER = LaunchTokenFilter.HEADER;

    /** Adds the test launch token to the request. */
    public static MockMvcRequestBuilder withToken(MockMvcRequestBuilder request) {
        return request.header(LAUNCH_TOKEN_HEADER, LAUNCH_TOKEN);
    }
}
