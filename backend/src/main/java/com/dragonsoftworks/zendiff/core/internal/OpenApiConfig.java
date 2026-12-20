package com.dragonsoftworks.zendiff.core.internal;

import com.dragonsoftworks.zendiff.core.Forbidden;

import io.swagger.v3.core.converter.ModelConverter;
import io.swagger.v3.core.jackson.ModelResolver;
import io.swagger.v3.core.util.Json;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.models.media.ArraySchema;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.IntegerSchema;
import io.swagger.v3.oas.models.media.MediaType;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.media.StringSchema;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.servers.Server;

import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springdoc.core.customizers.OperationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * spring.md section 6: one server {@code /}, every record component required unless
 * {@code @Nullable} (then absent when null), stable operation ids, one model per enum, and {@code
 * ApiProblem} as the default error response of every operation.
 */
@Configuration
class OpenApiConfig {

    private static final String PROBLEM = "ApiProblem";
    private static final String PROBLEM_REF = "#/components/schemas/" + PROBLEM;

    private final Set<String> recordSchemas = ConcurrentHashMap.newKeySet();

    static {
        // An enum becomes one shared model, not an inline copy per use.
        ModelResolver.enumsAsRef = true;
    }

    /** Remembers the schema names generated from Java records: only those get {@code required}. */
    @Bean
    ModelConverter recordSchemaTracker() {
        return (type, context, chain) -> {
            Schema<?> schema = chain.hasNext() ? chain.next().resolve(type, context, chain) : null;
            Class<?> raw = Json.mapper().constructType(type.getType()).getRawClass();
            if (raw.isRecord()) {
                recordSchemas.add(
                        schema != null && schema.getName() != null
                                ? schema.getName()
                                : raw.getSimpleName());
            }
            return schema;
        };
    }

    /** {@code <tag><MethodName>}, for example {@code settingsStatus}: stable, no numeric suffix. */
    @Bean
    OperationCustomizer stableOperationIds() {
        return (operation, handler) -> {
            Tag tag = handler.getBeanType().getAnnotation(Tag.class);
            String method = handler.getMethod().getName();
            operation.setOperationId(
                    tag == null
                            ? method
                            : tag.name()
                                    + Character.toUpperCase(method.charAt(0))
                                    + method.substring(1));
            return operation;
        };
    }

    @Bean
    OpenApiCustomizer coreOpenApi() {
        return api -> {
            api.setServers(List.of(new Server().url("/")));
            var schemas = api.getComponents().getSchemas();
            if (schemas != null) {
                schemas.forEach((name, schema) -> {
                    if (recordSchemas.contains(name)) {
                        requireNonNullable(schema);
                    }
                });
            }
            api.getComponents().addSchemas(PROBLEM, problemSchema());
            var problem =
                    new ApiResponse()
                            .description("Error")
                            .content(
                                    new Content()
                                            .addMediaType(
                                                    "application/problem+json",
                                                    new MediaType()
                                                            .schema(
                                                                    new Schema<>()
                                                                            .$ref(PROBLEM_REF))));
            if (api.getPaths() != null) {
                api.getPaths().values().stream()
                        .flatMap(p -> p.readOperations().stream())
                        .forEach(op -> op.getResponses().putIfAbsent("default", problem));
            }
        };
    }

    private static void requireNonNullable(Schema<?> schema) {
        if (schema.getProperties() == null) {
            return;
        }
        List<String> required = new ArrayList<>();
        schema.getProperties()
                .forEach((name, property) -> {
                    if (Boolean.TRUE.equals(property.getNullable())) {
                        // Null is not serialized (non_null), so the field is optional, not "T |
                        // null".
                        property.setNullable(null);
                    } else {
                        required.add(name);
                    }
                });
        schema.setRequired(required.isEmpty() ? null : required);
    }

    private static Schema<?> problemSchema() {
        var fieldError = new ObjectSchema();
        fieldError.addProperty("field", new StringSchema());
        fieldError.addProperty("code", new StringSchema());
        fieldError.addProperty("message", new StringSchema());
        fieldError.setRequired(List.of("field", "code", "message"));
        var problem = new ObjectSchema();
        problem.addProperty("type", new StringSchema());
        problem.addProperty("title", new StringSchema());
        problem.addProperty("status", new IntegerSchema());
        problem.addProperty("detail", new StringSchema());
        problem.addProperty("instance", new StringSchema());
        problem.addProperty("code", new StringSchema());
        problem.addProperty("errors", new ArraySchema().items(fieldError));
        problem.addProperty(Forbidden.REQUIRED_SCOPES, new ArraySchema().items(new StringSchema()));
        problem.addProperty(Forbidden.TOKEN_PAGE_URL, new StringSchema());
        problem.setRequired(List.of("type", "title", "status", "code", "errors"));
        return problem;
    }
}
