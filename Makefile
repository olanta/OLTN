# OLTN — build and publish shortcuts
# `make publish` bumps the patch version, builds and pushes the static site.

.DEFAULT_GOAL := help
.PHONY: help dev build test typecheck complexity complexity-check publish

help:
	@echo "Targets:"
	@echo "  make dev        start the dev server (http://localhost:5173)"
	@echo "  make build      typecheck and build into dist/"
	@echo "  make test       run the full test suite"
	@echo "  make typecheck  tsc --noEmit"
	@echo "  make complexity report top functions by cognitive complexity"
	@echo "  make complexity-check fail above the 15-point budget"
	@echo "  make publish    bump patch, build and publish to https://oltnclient.github.io"

dev:
	npm run dev

build:
	npm run build

test:
	npm test

typecheck:
	npm run typecheck

complexity:
	npm run complexity

complexity-check:
	npm run complexity:check

publish:
	npm version patch --no-git-tag-version
	$(MAKE) build
	node scripts/deploy-pages.mjs
