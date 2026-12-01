.PHONY: test test-go test-web lint-web build-go build-web compose-up compose-down

test: test-go test-web

test-go:
	go vet ./...
	go test -race -v ./...

build-go:
	go build -o bin/aegis-server ./cmd/server
	go build -o bin/aegis-agent ./cmd/agent

lint-web:
	cd apps/web && npm run typecheck && npm run lint

test-web:
	cd apps/web && npm test

build-web:
	cd apps/web && npm run build

compose-up:
	docker compose -f deploy/compose/docker-compose.yml --env-file deploy/compose/.env up -d

compose-down:
	docker compose -f deploy/compose/docker-compose.yml down
