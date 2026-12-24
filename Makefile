# Gates and desktop resources (spring/testing.md, shell.md sections 2 and 6).
# DSW points at the dsw-guidelines checkout: DSW=..., git config dsw.root (set by make hooks), else the sibling ../dsw-guidelines; run make ... DSW=<path> when elsewhere. bin/preset installs from it, never committed.
DSW ?= $(shell git config --get dsw.root 2>/dev/null || printf '%s' ../dsw-guidelines)
MAIN := com.dragonsoftworks.zendiff.ZendiffApplication
UNAME := $(shell uname -s)
comma := ,
# jscpd for bin/check comes pinned from the frontend's devDependencies.
export PATH := $(CURDIR)/frontend/node_modules/.bin:$(PATH)

# Same flags as the launch line in src-tauri/src/backend.rs (docs/shell.md), minus the per-run paths.
JVM_FLAGS := -XX:+UseSerialGC -XX:+UseCompactObjectHeaders -Xms128m -Xmx1g -XX:+ExitOnOutOfMemoryError \
	-XX:-UsePerfData -Djava.net.useSystemProxies=true
ifeq ($(UNAME),Darwin)
JVM_FLAGS += -Djavax.net.ssl.trustStoreType=KeychainStore-ROOT \
	-Djna.boot.library.path=natives -Dorg.sqlite.lib.path=natives
else ifneq (,$(filter MINGW% MSYS% CYGWIN%,$(UNAME)))
JVM_FLAGS += -Djavax.net.ssl.trustStoreType=Windows-ROOT
endif
# jdk.crypto.mscapi (Windows-ROOT) exists only in Windows JDKs: add it when the build JDK has it.
JLINK_EXTRA := $(if $(shell java --list-modules 2>/dev/null | grep '^jdk.crypto.mscapi@'),$(comma)jdk.crypto.mscapi)

.PHONY: demo check ci hooks frontend-install frontend frontend-steps frontend-client frontend-build backend coverage-floor dsw coverage desktop-resources desktop-frontend desktop-jre desktop-aot

# Demo (docs/shell.md): the app on the fake data of DemoConfig, throwaway data dir, no real services or keychain, on PORT.
PORT ?= 8080
demo:
	cd backend && tmp="$$(mktemp -d)" && trap 'rm -rf "$$tmp"' EXIT && \
		APP_LAUNCH_TOKEN=dev APP_DATA_DIR="$$tmp" APP_LOG_DIR="$$tmp/logs" \
		./mvnw spring-boot:test-run -Dspring-boot.run.arguments=--server.port=$(PORT)

# Run hooks and frontend install first, then frontend, backend and dsw in parallel with ordered logs; coverage-floor waits for both frontend and backend.
check: hooks frontend-install
	@tmp="$$(mktemp -d)"; \
	trap 'for p in "$$pf" "$$pb" "$$pd"; do [ -n "$$p" ] && kill "$$p" 2>/dev/null || true; done; rm -rf "$$tmp"' EXIT INT TERM; \
	$(MAKE) --no-print-directory DSW="$(DSW)" frontend-steps >"$$tmp/frontend.log" 2>&1 & pf=$$!; \
	$(MAKE) --no-print-directory DSW="$(DSW)" backend        >"$$tmp/backend.log"  2>&1 & pb=$$!; \
	$(MAKE) --no-print-directory DSW="$(DSW)" dsw            >"$$tmp/dsw.log"      2>&1 & pd=$$!; \
	rc=0; \
	wait "$$pf"; rcf=$$?; echo "==> frontend (exit $$rcf)"; cat "$$tmp/frontend.log"; [ "$$rcf" -eq 0 ] || rc=1; \
	wait "$$pb"; rcb=$$?; echo "==> backend (exit $$rcb)";  cat "$$tmp/backend.log";  [ "$$rcb" -eq 0 ] || rc=1; \
	wait "$$pd"; rcd=$$?; echo "==> dsw (exit $$rcd)";      cat "$$tmp/dsw.log";      [ "$$rcd" -eq 0 ] || rc=1; \
	pf=""; pb=""; pd=""; \
	if [ "$$rcf" -eq 0 ] && [ "$$rcb" -eq 0 ]; then \
		echo "==> coverage-floor"; \
		$(MAKE) --no-print-directory DSW="$(DSW)" coverage-floor || rc=1; \
	fi; \
	exit "$$rc"

# CI: what a clean clone can check, without the files bin/preset installs. The dsw rules run in the commit hook and make check.
ci: frontend-install frontend-client frontend-build backend
	cd frontend && npm test

# 0. Git pre-commit hook (.githooks/pre-commit, from bin/preset): per-change gates on staged files. Safe to rerun; git config is skipped outside git.
hooks:
	@missing=""; \
	if [ -d "$(DSW)/manifests" ]; then \
		for h in $$("$(DSW)/bin/manifest" get desktop hooks); do [ -f "$$h" ] || missing="$$missing $$h"; done; \
	elif [ ! -f .githooks/pre-commit ]; then missing="$$missing .githooks/pre-commit"; fi; \
	app="$$(grep -rl --include='*.java' '^@SpringBootApplication' backend/src/main/java 2>/dev/null | head -n 1 || true)"; \
	if [ -n "$$app" ]; then \
		pkg="$$(sed -n 's/^package \(.*\);.*/\1/p' "$$app" | head -n 1)"; \
		tdir="backend/src/test/java/$$(echo "$$pkg" | tr . /)"; \
		if [ -d "$(DSW)/manifests" ]; then \
			for name in $$("$(DSW)/bin/manifest" get desktop tests); do \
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

# 1. Frontend: install only when package-lock.json changed (stamp file); regenerate the client and diff, lint, test, translation ids, build.
frontend-install:
	@if [ -d frontend/node_modules/.bin ] && cmp -s frontend/package-lock.json frontend/node_modules/.dsw-lock; then \
		true; \
	else \
		(cd frontend && npm ci && cp package-lock.json node_modules/.dsw-lock); \
	fi

frontend: frontend-install frontend-steps

frontend-steps: frontend-client
	cd frontend && npm run lint && npm run test:coverage && npm run i18n
	@$(MAKE) --no-print-directory frontend-build

frontend-client:
	cd frontend && npm run api
	@test -z "$$(git diff --name-only -- frontend/src/app/api; git ls-files --others --exclude-standard -- frontend/src/app/api)" || \
		{ git status --short -- frontend/src/app/api; echo "[generated-client-fresh] The generated client is stale. Instead: run npm run api and commit frontend/src/app/api."; exit 1; }

frontend-build:
	cd frontend && npm run build

# 2. Backend: all tests (architecture, module tests, the spec writer), Enforcer; then the spec diff.
backend:
	cd backend && ./mvnw -B -ntp verify
	@test -z "$$(git diff --name-only -- backend/openapi.json; git ls-files --others --exclude-standard -- backend/openapi.json)" || \
		{ git diff -- backend/openapi.json; echo "[openapi-spec-fresh] backend/openapi.json is not what the controllers generate. Instead: run (cd backend && ./mvnw test -Dtest=OpenApiSpecTest), then npm run api in frontend/, and commit both."; exit 1; }

# 2b. Coverage floor (`coverage-floor`): lines per module, backend and frontend.
coverage-floor:
	cd frontend && node dsw.coverage.mjs

# 3. bin/check: formatting, PMD, Checkstyle, CPD, jscpd, the marker scan, gitleaks; --latest checks direct deps against latest stable releases.
dsw:
	"$(DSW)/bin/check" --latest .
	"$(DSW)/bin/check-overrides" .

# Coverage reports with links (the floor runs in make check as coverage-floor).
coverage:
	cd backend && ./mvnw -B -ntp test
	cd frontend && npm run test:coverage
	@echo "backend coverage:  backend/target/site/jacoco/index.html"
	@echo "frontend coverage: frontend/coverage/zendiff/index.html"

# Tauri bundle resources (docs/shell.md): backend/target/{jre,app,app.aot} and, on macOS, natives.
desktop-resources: desktop-frontend desktop-jre desktop-aot

# Frontend build used by desktop-resources (CI runs it once in its own step before desktop-jre).
desktop-frontend:
	cd frontend && npm ci && npx ng build --define "APP_BUILD_VERSION=$$(node -p "JSON.stringify(require('../src-tauri/tauri.conf.json').version)")"

# Jar, extract, jlink, natives. CI signs between this and desktop-aot (a changed jar drops the cache).
# Strip module-info.class into a temp copy so jdeps scans all app/lib jars (including ServiceLoader ones)
# without aborting on optional requires (e.g. jakarta.transaction -> jakarta.cdi).
# The jar is rebuilt only when a backend source or the frontend build is newer, so after make check (CI gates) the verified jar is reused.
BACKEND_INPUTS := $(shell find backend/pom.xml backend/src/main frontend/dist -type f 2>/dev/null)
# A listed file that is gone (a frontend rebuild renames its hashed chunks) counts as changed instead of stopping make.
$(BACKEND_INPUTS):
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

# AOT training run (docs/shell.md): the jlinked JRE, the launch classpath, a throwaway data dir.
desktop-aot:
	cd backend/target && tmp="$$(mktemp -d)" && \
		ptmp="$$tmp" && \
		if command -v cygpath >/dev/null 2>&1; then ptmp="$$(cygpath -m "$$tmp")"; fi && \
		APP_LAUNCH_TOKEN=train APP_DATA_DIR="$$ptmp" APP_LOG_DIR="$$ptmp" \
		jre/bin/java -XX:AOTCacheOutput=app.aot $(JVM_FLAGS) -XX:ErrorFile="$$ptmp/hs_err_%p.log" \
		-Dspring.context.exit=onRefresh -cp app/app.jar $(MAIN) --server.port=0; rc=$$?; rm -rf "$$tmp"; exit $$rc
