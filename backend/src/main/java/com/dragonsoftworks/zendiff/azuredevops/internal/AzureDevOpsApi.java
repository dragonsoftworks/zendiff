package com.dragonsoftworks.zendiff.azuredevops.internal;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.service.annotation.GetExchange;
import org.springframework.web.service.annotation.HttpExchange;
import org.springframework.web.util.UriBuilderFactory;

/**
 * Azure DevOps REST reads (pull requests: active only). Query strings sit in the templates because
 * Spring would percent-encode the {@code $} of {@code $top}/{@code $skip} when passed as
 * {@code @RequestParam}. {@code base} is the per-connection server URL (cloud or on-premises
 * collection); the personal access token goes in the Basic {@code authorization} header. Every
 * method returns the raw body: a sign-in page can arrive as HTTP 200 with any content type, so the
 * caller sniffs for HTML before parsing JSON. Status mapping and the size cap ({@code
 * maxBodyBytes}) live in {@link AzureDevOpsTransport}.
 */
@HttpExchange(accept = "application/json")
interface AzureDevOpsApi {

    /** Name of the request attribute that holds the response body cap in bytes. */
    String MAX_BODY_BYTES = "maxBodyBytes";

    /** Unversioned: Azure DevOps treats {@code _apis/connectionData} as preview-only. */
    @GetExchange("/_apis/connectionData")
    ResponseEntity<byte[]> connectionData(
            UriBuilderFactory base,
            @RequestHeader("Authorization") String authorization,
            @RequestAttribute(MAX_BODY_BYTES) int maxBodyBytes);

    @GetExchange("/_apis/projects/{project}?api-version={apiVersion}")
    ResponseEntity<byte[]> project(
            UriBuilderFactory base,
            @PathVariable String project,
            @PathVariable String apiVersion,
            @RequestHeader("Authorization") String authorization,
            @RequestAttribute(MAX_BODY_BYTES) int maxBodyBytes);

    @GetExchange("/{project}/_apis/git/repositories?$top={top}&api-version={apiVersion}")
    ResponseEntity<byte[]> repositories(
            UriBuilderFactory base,
            @PathVariable String project,
            @PathVariable int top,
            @PathVariable String apiVersion,
            @RequestHeader("Authorization") String authorization,
            @RequestAttribute(MAX_BODY_BYTES) int maxBodyBytes);

    @GetExchange(
            "/{project}/_apis/git/pullrequests?searchCriteria.status=active"
                    + "&$top={top}&$skip={skip}&api-version={apiVersion}")
    ResponseEntity<byte[]> pullRequests(
            UriBuilderFactory base,
            @PathVariable String project,
            @PathVariable int top,
            @PathVariable int skip,
            @PathVariable String apiVersion,
            @RequestHeader("Authorization") String authorization,
            @RequestAttribute(MAX_BODY_BYTES) int maxBodyBytes);

    @GetExchange(
            "/{project}/_apis/git/repositories/{repositoryId}/pullRequests/{pullRequestId}/threads"
                    + "?api-version={apiVersion}")
    ResponseEntity<byte[]> threads(
            UriBuilderFactory base,
            @PathVariable String project,
            @PathVariable String repositoryId,
            @PathVariable long pullRequestId,
            @PathVariable String apiVersion,
            @RequestHeader("Authorization") String authorization,
            @RequestAttribute(MAX_BODY_BYTES) int maxBodyBytes);
}
