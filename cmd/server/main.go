package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/aegis-secops/aegis/internal/ingest/api"
	"github.com/aegis-secops/aegis/internal/ingest/schema"
	"github.com/aegis-secops/aegis/internal/platform/config"
)

func main() {
	cfg := config.LoadFromEnv()

	var bundle schema.FixtureBundle
	if cfg.DemoModeEnabled {
		loaded, err := schema.LoadFixtureBundle(cfg.DemoFixturePath)
		if err != nil {
			log.Fatalf("failed to load demo fixture bundle from %s: %v", cfg.DemoFixturePath, err)
		}
		bundle = loaded
	}

	srv := api.NewServer(cfg, bundle)
	httpServer := &http.Server{
		Addr:              cfg.ListenAddr,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		log.Printf("aegis-server (%s) listening on %s (demo_mode=%v)", cfg.ServiceVersion, cfg.ListenAddr, cfg.DemoModeEnabled)
		if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
	}()

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)

	select {
	case err := <-errCh:
		log.Fatalf("server error: %v", err)
	case sig := <-sigCh:
		log.Printf("received %s, shutting down gracefully", sig)
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := httpServer.Shutdown(ctx); err != nil {
			log.Fatalf("graceful shutdown failed: %v", err)
		}
	}
}
