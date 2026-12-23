package com.dragonsoftworks.zendiff.azuredevops;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsDemoClient;
import com.dragonsoftworks.zendiff.azuredevops.internal.DemoWorld;

import org.springframework.beans.factory.config.BeanPostProcessor;

import java.util.List;

/**
 * The demo data set exposed to other modules' tests: the real Azure DevOps readers served by {@code
 * make demo}'s in-memory files.
 */
public final class AzureDevOpsDemoFixtures {

    private final DemoWorld world = new DemoWorld();

    /** Replaces the Azure DevOps API proxy with the in-memory demo API backed by this set. */
    public BeanPostProcessor apiPostProcessor() {
        return AzureDevOpsDemoClient.apiPostProcessor(world);
    }

    /** The demo projects, in data set order. */
    public List<DemoProject> projects() {
        return world.projects().stream()
                .map(project -> new DemoProject(project.organization(), project.name()))
                .toList();
    }

    /** One demo project's connection target. */
    public record DemoProject(String organization, String name) {}
}
