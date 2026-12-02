package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestRoutesDispatchAPIWrites(t *testing.T) {
	handler := routes(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusAccepted)
	}), t.TempDir())
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest(http.MethodPost, "/api/v1/auth/register", nil))
	if response.Code != http.StatusAccepted {
		t.Fatalf("API write returned %d", response.Code)
	}
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest(http.MethodPost, "/", nil))
	if response.Code != http.StatusMethodNotAllowed {
		t.Fatalf("static write returned %d", response.Code)
	}
}
