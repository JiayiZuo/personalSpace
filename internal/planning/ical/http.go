package ical

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"time"
)

// EventSource returns only events belonging to owner within the requested window.
// When sharedOnly is true it returns only explicitly shared events.
type EventSource func(ctx context.Context, owner string, from, to time.Time, sharedOnly bool) ([]Event, error)

type Handler struct {
	DB     *sql.DB
	Events EventSource
	// Owner resolves the authenticated account from the application's session.
	Owner func(*http.Request) (string, bool)
}

const feedPath = "/api/v1/calendar/feed/"

// Register mounts the calendar routes. Mount behind session and CSRF middleware
// for authenticated routes. Access logs must redact the feed URL.
func (h Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/v1/calendar/subscription", h.rotate)
	mux.HandleFunc("DELETE /api/v1/calendar/subscription", h.revoke)
	mux.HandleFunc("GET /api/v1/calendar/export.ics", h.download)
	mux.HandleFunc("GET "+feedPath+"{token}", h.feed)
}

func (h Handler) rotate(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	owner, ok := h.Owner(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	var input struct {
		IncludeTitles bool `json:"includeTitles"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&input); err != nil || decoder.Decode(new(any)) != io.EOF {
		http.Error(w, "invalid subscription settings", http.StatusBadRequest)
		return
	}
	var secret [32]byte
	rand.Read(secret[:])
	token := base64.RawURLEncoding.EncodeToString(secret[:])
	digest := sha256.Sum256(secret[:])
	_, err := h.DB.ExecContext(r.Context(), `
		INSERT INTO calendar_subscriptions (owner_id, token_digest, include_titles)
		VALUES (?, ?, ?)
		ON DUPLICATE KEY UPDATE
			token_digest = IF(owner_id = ?, ?, token_digest),
			include_titles = IF(owner_id = ?, ?, include_titles)
	`, owner, digest[:], input.IncludeTitles, owner, digest[:], owner, input.IncludeTitles)
	if err != nil {
		http.Error(w, "subscription unavailable", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]string{"path": feedPath + token})
}

func (h Handler) revoke(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.Owner(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	if _, err := h.DB.ExecContext(r.Context(), "DELETE FROM calendar_subscriptions WHERE owner_id = ?", owner); err != nil {
		http.Error(w, "subscription unavailable", http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h Handler) download(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.Owner(r)
	if !ok {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	h.serveCalendar(w, r, owner, false, true)
}

func (h Handler) feed(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	token := r.PathValue("token")
	secret, err := base64.RawURLEncoding.Strict().DecodeString(token)
	if err != nil || len(secret) != 32 {
		http.NotFound(w, r)
		return
	}
	digest := sha256.Sum256(secret)
	var owner string
	var includeTitles bool
	err = h.DB.QueryRowContext(r.Context(),
		"SELECT owner_id, include_titles FROM calendar_subscriptions WHERE token_digest = ?", digest[:],
	).Scan(&owner, &includeTitles)
	if errors.Is(err, sql.ErrNoRows) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		http.Error(w, "subscription unavailable", http.StatusInternalServerError)
		return
	}
	h.serveCalendar(w, r, owner, true, includeTitles)
}

func (h Handler) serveCalendar(w http.ResponseWriter, r *http.Request, owner string, sharedOnly, includeTitles bool) {
	w.Header().Set("Cache-Control", "private, no-store")
	now := time.Now().UTC()
	events, err := h.Events(r.Context(), owner, now.AddDate(0, -1, 0), now.AddDate(1, 0, 0), sharedOnly)
	if err != nil {
		http.Error(w, "calendar unavailable", http.StatusInternalServerError)
		return
	}
	if !includeTitles {
		events = append([]Event(nil), events...)
		for i := range events {
			events[i].Summary = "Busy"
		}
	}
	body, err := Encode(events)
	if err != nil {
		http.Error(w, "calendar unavailable", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/calendar; charset=utf-8")
	if !sharedOnly {
		w.Header().Set("Content-Disposition", `attachment; filename="personal-space.ics"`)
	}
	io.WriteString(w, body)
}
