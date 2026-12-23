package com.dragonsoftworks.zendiff.core.internal;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;

import tools.jackson.databind.json.JsonMapper;

/** desktop.md section 2 steps 7 and 8: the launch token guards /api/**, everything else is open. */
@Configuration
public class SecurityConfig {

    static final String CSP =
            "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; "
                    + "form-action 'self'; frame-ancestors 'none'";

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http, LaunchChannel channel, JsonMapper json) {
        http.csrf(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(h -> h.contentSecurityPolicy(c -> c.policyDirectives(CSP)))
                .addFilterBefore(
                        new LaunchTokenFilter(channel), AnonymousAuthenticationFilter.class)
                .authorizeHttpRequests(
                        a -> a.requestMatchers("/api/**").authenticated().anyRequest().permitAll())
                .exceptionHandling(e ->
                        e.authenticationEntryPoint((request, response, ex) ->
                                Problems.write(
                                        response,
                                        json,
                                        Problems.of(
                                                HttpStatus.UNAUTHORIZED,
                                                "auth.unauthenticated",
                                                "Missing or wrong launch token"))));
        return http.build();
    }
}
