package ical

import (
	"strings"
	"testing"
	"time"
	"unicode/utf8"
)

func TestEncode(t *testing.T) {
	zone := time.FixedZone("UTC+8", 8*60*60)
	start := time.Date(2026, 12, 1, 0, 0, 0, 0, zone)
	summary := strings.Repeat("攀岩", 16) + ",\nEND:VEVENT"
	event := Event{UID: "one@example.test", Summary: summary, Updated: start, Start: start, End: start.AddDate(0, 0, 1), AllDay: true}
	ics, err := Encode([]Event{event})
	if err != nil {
		t.Fatal(err)
	}
	for _, line := range strings.Split(ics, "\r\n") {
		if len(line) > 75 || !utf8.ValidString(line) {
			t.Fatalf("invalid physical line: %q", line)
		}
	}
	unfolded := strings.ReplaceAll(ics, "\r\n ", "")
	for _, field := range []string{"DTSTART;VALUE=DATE:20261201", "DTEND;VALUE=DATE:20261202", "DTSTAMP:20261130T160000Z", "SUMMARY:" + strings.Repeat("攀岩", 16) + "\\,\\nEND:VEVENT"} {
		if !strings.Contains(unfolded, field+"\r\n") {
			t.Errorf("missing field %q", field)
		}
	}
	if _, err := Encode([]Event{event, event}); err == nil {
		t.Error("duplicate UID accepted")
	}
}
