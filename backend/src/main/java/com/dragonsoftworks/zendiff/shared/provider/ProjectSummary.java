package com.dragonsoftworks.zendiff.shared.provider;

/** A project a credential can see on a server: its stable id and the name a connection stores. */
public record ProjectSummary(String id, String name) {}
