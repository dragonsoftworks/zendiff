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

/**
 * spring/web.md: one server {@code /}, every record component required unless {@code @Nullable}
 * (then absent when null), stable operation ids, one model per enum, and {@code ApiProblem} as the
 * default error response of every operation.
 */
@Configuration
class OpenApiConfig {

    private static final String RECORD = "x-record";
    // Says why a property is not required, so the contract gate can tell it from a forgotten one.
    private static final String OMITTED = "x-omitted-when-null";
    private static final String PROBLEM = "ApiProblem";
    private static final String PROBLEM_REF = "#/components/schemas/" + PROBLEM;

    static {
        // An enum becomes one shared model, not an inline copy per use.
        ModelResolver.enumsAsRef = true;
    }

    /**
     * Marks the models generated from Java records: only those get {@code required}. The mark is on
     * the model, not in this bean: swagger's converter registry is shared by every context of the
     * JVM, so the converter that runs may belong to another context than the customizer.
     */
    @Bean
    ModelConverter recordSchemaMarker() {
        return (type, context, chain) -> {
            Schema<?> schema = chain.hasNext() ? chain.next().resolve(type, context, chain) : null;
            if (schema != null
                    && Json.mapper().constructType(type.getType()).getRawClass().isRecord()) {
                String ref = schema.get$ref();
                Schema<?> model =
                        ref == null
                                ? schema
                                : context.getDefinedModels()
                                        .get(ref.substring(ref.lastIndexOf('/') + 1));
                if (model != null) {
                    model.addExtension(RECORD, true);
                }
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
            if (api.getComponents().getSchemas() != null) {
                api.getComponents()
                        .getSchemas()
                        .values()
                        .forEach(schema -> {
                            if (schema.getExtensions() != null
                                    && schema.getExtensions().remove(RECORD) != null) {
                                requireNonNullable(schema);
                            }
                        });
            }
            api.getComponents().addSchemas(PROBLEM, problemSchema());
            ApiResponse problem =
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
                        property.addExtension(OMITTED, true);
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
        problem.addProperty("type", omittable());
        problem.addProperty("title", new StringSchema());
        problem.addProperty("status", new IntegerSchema());
        problem.addProperty("detail", omittable());
        problem.addProperty("instance", omittable());
        problem.addProperty("code", new StringSchema());
        problem.addProperty("errors", new ArraySchema().items(fieldError));
        var scopes = new ArraySchema();
        scopes.setItems(new StringSchema());
        scopes.addExtension(OMITTED, true);
        problem.addProperty(Forbidden.REQUIRED_SCOPES, scopes);
        problem.addProperty(Forbidden.TOKEN_PAGE_URL, omittable());
        problem.setRequired(List.of("title", "status", "code", "errors"));
        return problem;
    }

    private static Schema<?> omittable() {
        var schema = new StringSchema();
        schema.addExtension(OMITTED, true);
        return schema;
    }
}
