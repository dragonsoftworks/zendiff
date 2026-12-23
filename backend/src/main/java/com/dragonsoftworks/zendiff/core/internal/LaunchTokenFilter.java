package com.dragonsoftworks.zendiff.core.internal;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import lombok.RequiredArgsConstructor;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * Authenticates {@code /api/**} requests that carry the launch token in {@code X-App-Token}; any
 * other request stays anonymous, so the chain answers 401 (desktop.md section 2 step 7).
 */
@RequiredArgsConstructor
public class LaunchTokenFilter extends OncePerRequestFilter {

    public static final String HEADER = "X-App-Token";

    private final LaunchChannel channel;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (channel.matches(request.getHeader(HEADER))) {
            UsernamePasswordAuthenticationToken auth =
                    UsernamePasswordAuthenticationToken.authenticated("app", null, List.of());
            SecurityContextHolder.getContext().setAuthentication(auth);
        }
        chain.doFilter(request, response);
    }
}
