# Gates and desktop resources (spring.md section 7, desktop.md sections 2 and 6).
# DSW points at the dsw-guidelines checkout (a sibling by default; bin/preset installs from it, never committed); bin/check is internal: make check runs it, make ci (CI) does not.
DSW ?= ../dsw-guidelines
MAIN := com.dragonsoftworks.zendiff.ZendiffApplication
UNAME := $(shell uname -s)
# jscpd for bin/check comes pinned from the frontend's devDependencies.
export PATH := $(CURDIR)/frontend/node_modules/.bin:$(PATH)

# Same flags as the launch line in src-tauri/src/backend.rs (desktop.md section 2 step 2), minus the per-run paths.
JVM_FLAGS := -XX:+UseSerialGC -XX:+UseCompactObjectHeaders -Xms128m -Xmx1g -XX:+ExitOnOutOfMemoryError \
	-XX:-UsePerfData -Djava.net.useSystemProxies=true
ifeq ($(UNAME),Darwin)
JVM_FLAGS += -Djavax.net.ssl.trustStoreType=KeychainStore-ROOT \
	-Djna.boot.library.path=natives -Dorg.sqlite.lib.path=natives
else ifneq (,$(filter MINGW% MSYS% CYGWIN%,$(UNAME)))
JVM_FLAGS += -Djavax.net.ssl.trustStoreType=Windows-ROOT
endif
# jdk.crypto.mscapi (Windows-ROOT) exists only in Windows JDKs: add it when the build JDK has it.
comma := ,
JLINK_EXTRA := $(if $(shell java --list-modules 2>/dev/null | grep '^jdk.crypto.mscapi@'),$(comma)jdk.crypto.mscapi)

.PHONY: layout check ci hooks frontend backend coverage-floor dsw coverage desktop-resources desktop-frontend desktop-jre desktop-aot demo

check: hooks frontend backend coverage-floor dsw

# CI: the same gates without the internal bin/check.
ci: frontend backend coverage-floor

# 0. Git pre-commit hook (.githooks/pre-commit, from bin/preset): per-change gates on staged files. Safe to rerun; skipped outside git.
hooks:
	@missing=""; \
	if [ ! -f .githooks/pre-commit ]; then missing="$$missing .githooks/pre-commit"; fi; \
	app="$$(grep -rl --include='*.java' '^@SpringBootApplication' backend/src/main/java 2>/dev/null | head -n 1 || true)"; \
	if [ -n "$$app" ]; then \
		pkg="$$(sed -n 's/^package \(.*\);.*/\1/p' "$$app" | head -n 1)"; \
		tdir="backend/src/test/java/$$(echo "$$pkg" | tr . /)"; \
		if [ -d "$(DSW)/presets/spring" ]; then \
			for f in "$(DSW)"/presets/spring/Dsw*Test.java "$(DSW)"/presets/desktop/Dsw*Test.java; do \
				[ -f "$$f" ] || continue; \
				name="$$(basename "$$f")"; \
				[ "$$name" = DswTenantIndexTest.java ] && continue; \
				[ -f "$$tdir/$$name" ] || missing="$$missing $$tdir/$$name"; \
			done; \
		elif [ -z "$$(find "$$tdir" -maxdepth 1 -name 'Dsw*Test.java' 2>/dev/null | head -n 1)" ]; then \
			missing="$$missing $$tdir/Dsw*Test.java"; \
		fi; \
	fi; \
	if [ -n "$$missing" ]; then \
		echo "hooks: missing preset files:$$missing — run: $(DSW)/bin/preset desktop ." >&2; \
		exit 1; \
	fi; \
	if git rev-parse --git-dir >/dev/null 2>&1; then git config core.hooksPath .githooks && git config dsw.root "$(DSW)"; fi

# 1. Frontend: install, regenerate the client and diff, lint, test, translation ids, build.
frontend:
	cd frontend && npm ci && npm run api
	@test -z "$$(git diff --name-only -- frontend/src/app/api; git ls-files --others --exclude-standard -- frontend/src/app/api)" || \
		{ git status --short -- frontend/src/app/api; echo "stale client: commit the output of npm run api"; exit 1; }
	cd frontend && npm run lint && npm run test:coverage && npm run i18n && npm run build

# 2. Backend: all tests (architecture, module tests, the spec writer), Enforcer; then the spec diff.
backend:
	cd backend && ./mvnw -B -ntp verify
	@test -z "$$(git diff --name-only -- backend/openapi.json; git ls-files --others --exclude-standard -- backend/openapi.json)" || \
		{ git diff -- backend/openapi.json; echo "stale spec: commit backend/openapi.json and rerun npm run api"; exit 1; }

# Demo: the backend on the test classpath with fixture data (no network, no keychain, throwaway data dir) on port $(PORT); pair with the frontend dev server (npm start).
PORT ?= 8080
FEPORT ?= 4200
demo:
	@d=$$(mktemp -d) && mkdir -p $$d/logs && cd backend && APP_LAUNCH_TOKEN=dev APP_DATA_DIR=$$d APP_LOG_DIR=$$d/logs ./mvnw -q -ntp spring-boot:test-run -Dspring-boot.run.arguments=--server.port=$(PORT)

# Alignment and symmetry (angular.md section 9): needs Chrome; starts the demo (PORT) and the dev server (FEPORT), checks frontend/dsw.layout.json, stops both. Not part of make check.
layout:
	@set -e; tmp="$$(mktemp -d)"; mkdir -p "$$tmp/logs"; \
	sed 's#"target": *"http://127.0.0.1:[0-9]*"#"target": "http://127.0.0.1:$(PORT)"#' frontend/proxy.conf.json >"$$tmp/proxy.json"; \
	sed 's#localhost:[0-9]*#localhost:$(FEPORT)#' frontend/dsw.layout.json >"$$tmp/layout.json"; \
	(cd backend && APP_LAUNCH_TOKEN=dev APP_DATA_DIR="$$tmp" APP_LOG_DIR="$$tmp/logs" exec ./mvnw -q -ntp spring-boot:test-run -Dspring-boot.run.arguments=--server.port=$(PORT)) & be=$$!; \
	(cd frontend && exec env -u PORT node_modules/.bin/ng serve --proxy-config "$$tmp/proxy.json" --port $(FEPORT)) & fe=$$!; \
	trap 'pkill -P $$be 2>/dev/null; pkill -P $$fe 2>/dev/null; kill $$be $$fe 2>/dev/null; rm -rf "$$tmp"' EXIT; \
	for i in $$(seq 1 180); do curl -sf -o /dev/null http://localhost:$(FEPORT)/ && curl -s -o /dev/null http://localhost:$(PORT)/ && break; sleep 1; done; \
	cd frontend && node dsw.layout.mjs "$$tmp/layout.json"

# 2b. Coverage floor (spring.md and angular.md section 7): 80% of lines per module, backend and frontend.
coverage-floor:
	cd frontend && node dsw.coverage.mjs

# 3. bin/check: formatting, PMD, Checkstyle, CPD, jscpd, the marker scan, gitleaks; --osv adds the lockfile CVE scan, --latest checks direct deps against latest stable releases.
dsw:
	"$(DSW)/bin/check" --osv --latest .

# Coverage reports with links (the 80% floor runs in make check as coverage-floor).
coverage:
	cd backend && ./mvnw -B -ntp test
	cd frontend && npm run test:coverage
	@echo "backend coverage:  backend/target/site/jacoco/index.html"
	@echo "frontend coverage: frontend/coverage/zendiff/index.html"

# Tauri bundle resources (desktop.md section 1): backend/target/{jre,app,app.aot} and, on macOS, natives.
desktop-resources: desktop-frontend desktop-jre desktop-aot

# Frontend build used by desktop-resources (CI runs it once in its own step before desktop-jre).
desktop-frontend:
	cd frontend && npm ci && npx ng build --define "APP_BUILD_VERSION=$$(node -p "JSON.stringify(require('../src-tauri/tauri.conf.json').version)")"

# Jar, extract, jlink, natives. CI signs between this and desktop-aot (a changed jar drops the cache).
# Strip module-info.class into a temp copy so jdeps scans all app/lib jars (including ServiceLoader ones)
# without aborting on optional requires (e.g. jakarta.transaction -> jakarta.cdi).
# The jar is rebuilt only when a backend source or the frontend build is newer, so after make check (CI gates) the verified jar is reused.
BACKEND_INPUTS := $(shell find backend/pom.xml backend/src/main frontend/dist -type f 2>/dev/null)
backend/target/app.jar: $(BACKEND_INPUTS)
	cd backend && ./mvnw -B -ntp package -DskipTests

desktop-jre: backend/target/app.jar
	cd backend/target && rm -rf app jre natives app.aot .jdeps-tmp && java -Djarmode=tools -jar app.jar extract --destination app
	cd backend/target && ( \
		trap 'rm -rf .jdeps-tmp' EXIT; mkdir -p .jdeps-tmp/lib; \
		printf '%s\n' \
			'import java.nio.file.*; import java.util.zip.*;' \
			'void main(String[] a) throws Exception {' \
			'  try (var s = Files.list(Path.of(a[0]))) {' \
			'    for (Path p : s.filter(x -> x.toString().endsWith(".jar")).toList()) {' \
			'      Path d = Path.of(a[1]).resolve(p.getFileName());' \
			'      try (var z = new ZipFile(p.toFile())) {' \
			'        if (z.stream().noneMatch(e -> e.getName().endsWith("module-info.class"))) { Files.copy(p, d); continue; }' \
			'        try (var o = new ZipOutputStream(Files.newOutputStream(d))) {' \
			'          o.setLevel(Deflater.NO_COMPRESSION);' \
			'          for (var it = z.entries().asIterator(); it.hasNext(); ) {' \
			'            var e = it.next(); if (e.getName().endsWith("module-info.class")) continue;' \
			'            var ne = new ZipEntry(e.getName()); if (e.getTime() >= 0) ne.setTime(e.getTime());' \
			'            o.putNextEntry(ne); try (var in = z.getInputStream(e)) { in.transferTo(o); } o.closeEntry();' \
			'          }' \
			'        }' \
			'      }' \
			'    }' \
			'  }' \
			'}' > .jdeps-tmp/Strip.java && \
		java .jdeps-tmp/Strip.java app/lib .jdeps-tmp/lib && \
		mods="$$(jdeps --ignore-missing-deps --print-module-deps --multi-release 25 --recursive --class-path '.jdeps-tmp/lib/*' app/app.jar .jdeps-tmp/lib/*.jar)" && \
		jlink --strip-debug --no-man-pages --no-header-files --output jre --add-modules "$$mods,jdk.localedata,jdk.charsets$(JLINK_EXTRA)" \
	)
	chmod -R u+w backend/target/jre  # jlink writes read-only files; tauri copies them on every build
ifeq ($(UNAME),Darwin)
	cd backend/target && mkdir -p natives && arch="$$(uname -m)" && \
		jna="$$(ls app/lib/jna-[0-9]*.jar)" && sqlite="$$(ls app/lib/sqlite-jdbc-*.jar)" && \
		jdir="darwin-$$( [ "$$arch" = arm64 ] && echo aarch64 || echo x86-64)" && \
		sdir="org/sqlite/native/Mac/$$( [ "$$arch" = arm64 ] && echo aarch64 || echo x86_64)" && \
		unzip -oj "$$jna" "com/sun/jna/$$jdir/libjnidispatch.jnilib" -d natives && \
		unzip -oj "$$sqlite" "$$sdir/libsqlitejdbc.dylib" -d natives && \
		zip -dq "$$jna" 'com/sun/jna/darwin*' && zip -dq "$$sqlite" 'org/sqlite/native/Mac/*'
endif

# AOT training run (desktop.md section 2 step 10): the jlinked JRE, the launch classpath, a throwaway data dir.
desktop-aot:
	cd backend/target && tmp="$$(mktemp -d)" && \
		ptmp="$$tmp" && \
		if command -v cygpath >/dev/null 2>&1; then ptmp="$$(cygpath -m "$$tmp")"; fi && \
		APP_LAUNCH_TOKEN=train APP_DATA_DIR="$$ptmp" APP_LOG_DIR="$$ptmp" \
		jre/bin/java -XX:AOTCacheOutput=app.aot $(JVM_FLAGS) -XX:ErrorFile="$$ptmp/hs_err_%p.log" \
		-Dspring.context.exit=onRefresh -cp app/app.jar $(MAIN) --server.port=0; rc=$$?; rm -rf "$$tmp"; exit $$rc
