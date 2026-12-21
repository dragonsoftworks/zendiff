# testdata

Fake data for `make demo` and the tests: invented values, no real services, tokens or customer content.

- `azuredevops/`: Azure DevOps REST responses (see its README). On the test classpath via `testResources` in `backend/pom.xml`.
- `make demo PORT=8080` runs `./mvnw spring-boot:test-run` with `TestZendiffApplication` (`backend/src/test`), which loads `DevFixtures`: the real Azure DevOps service reads these fixtures, the secret store is in memory, one demo connection is created. The data dir is a throwaway temp folder.
- Add a fixture here when a screen needs data; `DevFixtures` wires it.
