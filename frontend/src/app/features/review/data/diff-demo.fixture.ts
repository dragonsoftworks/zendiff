/** Two revisions of a small Java class, shown by the diff demo page. */
export const ORIGINAL = `package com.dragonsoftworks.zendiff.demo;

import java.util.List;

public class Greeter {

    private final String name;

    public Greeter(String name) {
        this.name = name;
    }

    public String greet() {
        return "Hello, " + name;
    }

    public List<String> tags() {
        return List.of("demo");
    }
}
`;

export const MODIFIED = `package com.dragonsoftworks.zendiff.demo;

import java.util.List;

public class Greeter {

    private final String name;

    public Greeter(String name) {
        this.name = name;
    }

    public String greet() {
        return "Hello, " + name + "!";
    }

    public List<String> tags() {
        return List.of("demo", "monaco");
    }

    public int nameLength() {
        return name.length();
    }
}
`;
