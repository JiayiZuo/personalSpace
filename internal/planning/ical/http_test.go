package ical

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestCalendarRoutesRequireAuthorization(t *testing.T) {
	handler := Handler{Owner: func(*http.Request) (string, bool) { return "", false }}
	mux := http.NewServeMux()
	handler.Register(mux)

	for _, route := range []struct {
		method string
		path   string
		status int
	}{
		{http.MethodGet, "/api/v1/calendar/export.ics", http.StatusUnauthorized},
		{http.MethodPost, "/api/v1/calendar/subscription", http.StatusUnauthorized},
		{http.MethodDelete, "/api/v1/calendar/subscription", http.StatusUnauthorized},
		{http.MethodGet, feedPath + "invalid", http.StatusNotFound},
	} {
		response := httptest.NewRecorder()
		mux.ServeHTTP(response, httptest.NewRequest(route.method, route.path, nil))
		if response.Code != route.status {
			t.Errorf("%s %s: got %d, want %d", route.method, route.path, response.Code, route.status)
		}
	}
}

func TestFeedMasksTitlesWithoutChangingSource(t *testing.T) {
	start := time.Now().UTC()
	events := []Event{{UID: "event", Summary: "Private title", Updated: start, Start: start, End: start.Add(time.Hour)}}
	handler := Handler{Events: func(_ context.Context, owner string, from, to time.Time, sharedOnly bool) ([]Event, error) {
		if owner != "account" || !sharedOnly || !from.Before(start) || !to.After(start) {
			t.Fatal("unexpected event query scope")
		}
		return events, nil
	}}
	response := httptest.NewRecorder()
	handler.serveCalendar(response, httptest.NewRequest(http.MethodGet, "/", nil), "account", true, false)
	if response.Code != http.StatusOK || response.Header().Get("Cache-Control") != "private, no-store" {
		t.Fatalf("unexpected response: %d %v", response.Code, response.Header())
	}
	if !strings.Contains(response.Body.String(), "SUMMARY:Busy\r\n") || strings.Contains(response.Body.String(), "Private title") || events[0].Summary != "Private title" {
		t.Fatal("feed did not safely mask the title")
	}
}
