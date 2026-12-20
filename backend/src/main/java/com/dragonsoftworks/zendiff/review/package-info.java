/**
 * Review module: the inbox and the diff review; reads the active connection from {@code
 * connections} and calls pull request providers through {@code shared::provider}.
 */
@ApplicationModule(allowedDependencies = {"connections", "shared::provider", "shared::anchoring"})
package com.dragonsoftworks.zendiff.review;

import org.springframework.modulith.ApplicationModule;
