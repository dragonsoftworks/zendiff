/**
 * The contract a pull request provider (Azure DevOps first) fulfils; modules depend on this, never
 * on a concrete provider. Named interface {@code provider}, so modules may use it.
 */
@NamedInterface("provider")
@NullMarked
package com.dragonsoftworks.zendiff.shared.provider;

import org.jspecify.annotations.NullMarked;
import org.springframework.modulith.NamedInterface;
