package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"strings"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humachi"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/cors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"

	"github.com/m-amirazmi/baiki-api/internal/database"
)

type OutletDTO struct {
	ID     uuid.UUID `json:"id"`
	Name   string    `json:"name"`
	IsHQ   bool      `json:"is_hq"`
	Status string    `json:"status"`
}

type ListOutletsOutput struct {
	Body struct {
		Outlets []OutletDTO `json:"outlets"`
	}
}

func main() {
	_ = godotenv.Load()
	ctx := context.Background()

	dbUrl := os.Getenv("DATABASE_URL")
	if dbUrl == "" {
		dbUrl = "postgres://baiki:baiki@localhost:5432/baiki?sslmode=disable"
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	allowedOrigins := []string{"http://localhost:5173", "http://localhost:5174"}
	if rawOrigins := os.Getenv("CORS_ORIGINS"); rawOrigins != "" {
		allowedOrigins = strings.Split(rawOrigins, ",")
	}

	pool, err := pgxpool.New(ctx, dbUrl)
	if err != nil {
		log.Fatalf("unable to connect to database: %v", err)
	}
	defer pool.Close()

	if err := pool.Ping(ctx); err != nil {
		log.Fatalf("unable to ping database: %v", err)
	}

	queries := database.New(pool)

	router := chi.NewMux()
	router.Use(cors.Handler(cors.Options{
		AllowedOrigins:   allowedOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
		AllowCredentials: true,
	}))

	api := humachi.New(router, huma.DefaultConfig("Baiki POS API", "0.0.1"))

	huma.Register(api, huma.Operation{
		OperationID: "list-active-outlets",
		Method:      http.MethodGet,
		Path:        "/api/outlets",
		Summary:     "List active outlets",
		Tags:        []string{"Shop"},
	}, func(ctx context.Context, _ *struct{}) (*ListOutletsOutput, error) {
		rows, err := queries.ListActiveOutlets(ctx)
		if err != nil {
			return nil, huma.Error500InternalServerError("failed to list outlets", err)
		}

		outlets := make([]OutletDTO, 0, len(rows))
		for _, r := range rows {
			outlets = append(outlets, OutletDTO{
				ID:     r.ID,
				Name:   r.Name,
				IsHQ:   r.IsHq,
				Status: r.Status,
			})
		}

		resp := &ListOutletsOutput{}
		resp.Body.Outlets = outlets
		return resp, nil
	})

	log.Printf("Baiki API running at http://localhost:%s (Docs: http://localhost:%s/docs)", port, port)
	if err := http.ListenAndServe(":"+port, router); err != nil {
		log.Fatal(err)
	}
}
