package com.dragonsoftworks.zendiff.core;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks a repository method or repository whose table is small and fixed, so an unbounded list
 * return is allowed (docs/spring/rules.md rule 24).
 */
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.METHOD, ElementType.TYPE})
public @interface SmallTable {
    /** Why the table stays small. */
    String reason();
}
