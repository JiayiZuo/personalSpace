package main

import (
	"context"
	"database/sql"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	_ "github.com/go-sql-driver/mysql"
	"github.com/redis/go-redis/v9"
	"github.com/twmb/franz-go/pkg/kgo"
	"personalspace/internal/workspace"
)

func env(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func main() {
	dsn := os.Getenv("MYSQL_DSN")
	if dsn == "" {
		log.Fatal("MYSQL_DSN is required")
	}
	db, err := sql.Open("mysql", dsn)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(20)
	db.SetConnMaxLifetime(3 * time.Minute)
	options := &redis.Options{Addr: env("REDIS_ADDR", "127.0.0.1:6379"), Password: os.Getenv("REDIS_PASSWORD")}
	if url := os.Getenv("REDIS_URL"); url != "" {
		options, err = redis.ParseURL(url)
		if err != nil {
			log.Fatal("REDIS_URL is invalid")
		}
	}
	cache := redis.NewClient(options)
	defer cache.Close()
	origin := strings.TrimRight(env("APP_ORIGIN", env("RENDER_EXTERNAL_URL", "http://localhost:5173")), "/")
	root := env("ATTACHMENT_ROOT", "data/attachments")
	app := workspace.Server{DB: db, Redis: cache, Origin: origin, SecureCookies: strings.HasPrefix(origin, "https://"), AttachmentRoot: root}
	switch env("ATTACHMENT_BACKEND", "local") {
	case "disabled":
		app.AttachmentsDisabled = true
	case "local":
		if os.Getenv("RENDER_EXTERNAL_URL") != "" {
			log.Fatal("Render requires ATTACHMENT_BACKEND=disabled or s3")
		}
	case "s3":
		bucket, accessKey, secretKey := os.Getenv("S3_BUCKET"), os.Getenv("S3_ACCESS_KEY"), os.Getenv("S3_SECRET_KEY")
		if bucket == "" || accessKey == "" || secretKey == "" {
			log.Fatal("S3_BUCKET, S3_ACCESS_KEY and S3_SECRET_KEY are required")
		}
		app.CloudAttachments = workspace.NewS3Storage(os.Getenv("S3_ENDPOINT"), env("S3_REGION", "auto"), bucket, accessKey, secretKey)
	default:
		log.Fatal("ATTACHMENT_BACKEND must be local, s3 or disabled")
	}
	if !app.AttachmentsDisabled {
		if err := os.MkdirAll(root, 0700); err != nil {
			log.Fatal(err)
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := app.Ping(ctx); err != nil {
		log.Fatal(err)
	}
	if brokers := os.Getenv("KAFKA_BROKERS"); brokers != "" {
		broker, err := kgo.NewClient(kgo.SeedBrokers(strings.Split(brokers, ",")...), kgo.AllowAutoTopicCreation())
		if err != nil {
			log.Fatal(err)
		}
		defer broker.Close()
		go workspace.Relay(context.Background(), db, broker)
	}
	handler := routes(app.Handler(), env("WEB_ROOT", "apps/web/dist"))
	port := env("PORT", "8080")
	if number, err := strconv.Atoi(port); err != nil || number < 1 || number > 65535 {
		log.Fatal("PORT must be a valid TCP port")
	}
	server := &http.Server{Addr: env("LISTEN_ADDR", ":"+port), Handler: handler, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 30 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: 60 * time.Second}
	log.Printf("listening on %s", server.Addr)
	log.Fatal(server.ListenAndServe())
}

func routes(api http.Handler, static string) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("/api/", api)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			w.WriteHeader(http.StatusMethodNotAllowed)
			return
		}
		if strings.HasPrefix(r.URL.Path, "/assets/") {
			http.FileServer(http.Dir(static)).ServeHTTP(w, r)
			return
		}
		http.ServeFile(w, r, filepath.Join(static, "index.html"))
	})
	return mux
}
