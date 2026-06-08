.PHONY: install build test lint typecheck clean help

# ─── Variables ────────────────────────────────────────────────────────────────
NODE_MODULES := node_modules
DIST         := dist
COVERAGE     := coverage

# ─── Default ──────────────────────────────────────────────────────────────────
.DEFAULT_GOAL := help

## help: Print this help message
help:
	@echo ""
	@echo "  @aether/client-mesh — available targets:"
	@echo ""
	@grep -E '^##' Makefile | sed 's/^## /  /' | column -t -s ':'
	@echo ""

# ─── Targets ──────────────────────────────────────────────────────────────────

## install: Install npm dependencies
install:
	npm install

## build: Compile TypeScript sources to dist/
build: install
	npm run build

## test: Run Jest unit tests
test: install
	npm test

## test-ci: Run Jest with coverage in CI mode
test-ci: install
	npm run test:ci

## lint: Run ESLint over src/ and tests/
lint: install
	npm run lint

## lint-fix: Auto-fix lint issues
lint-fix: install
	npm run lint:fix

## typecheck: Run tsc without emitting (type check only)
typecheck: install
	npm run typecheck

## clean: Remove build artefacts and coverage output
clean:
	rm -rf $(DIST) $(COVERAGE)

## clean-all: Remove build artefacts, coverage, and node_modules
clean-all: clean
	rm -rf $(NODE_MODULES)
