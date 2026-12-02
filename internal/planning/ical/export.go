// Package ical encodes calendar events for downloads and read-only feeds.
package ical

import (
	"fmt"
	"strings"
	"time"
	"unicode/utf8"
)

type Event struct {
	UID     string
	Summary string
	Updated time.Time
	Start   time.Time
	End     time.Time
	// AllDay uses the local calendar dates in Start and End, with End exclusive.
	AllDay bool
	// Frequency is an optional RFC 5545 frequency from the supported set.
	Frequency string
}

const utcFormat = "20060102T150405Z"

var escapeText = strings.NewReplacer("\\", "\\\\", "\r\n", "\\n", "\r", "\\n", "\n", "\\n", ";", "\\;", ",", "\\,")

func Encode(events []Event) (string, error) {
	var out strings.Builder
	out.WriteString("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Personal Space//Calendar//EN\r\n")
	seen := make(map[string]struct{}, len(events))
	for _, event := range events {
		start, end := event.Start.UTC().Format(utcFormat), event.End.UTC().Format(utcFormat)
		dateParameter := ""
		if event.AllDay {
			start, end = event.Start.Format("20060102"), event.End.Format("20060102")
			dateParameter = ";VALUE=DATE"
		}
		if strings.TrimSpace(event.UID) == "" || event.Start.IsZero() || event.End.IsZero() || event.Updated.IsZero() || start >= end {
			return "", fmt.Errorf("invalid calendar event")
		}
		if _, exists := seen[event.UID]; exists {
			return "", fmt.Errorf("duplicate calendar event UID")
		}
		seen[event.UID] = struct{}{}

		out.WriteString("BEGIN:VEVENT\r\n")
		writeLine(&out, "UID:"+escapeText.Replace(event.UID))
		writeLine(&out, "DTSTAMP:"+event.Updated.UTC().Format(utcFormat))
		writeLine(&out, "DTSTART"+dateParameter+":"+start)
		writeLine(&out, "DTEND"+dateParameter+":"+end)
		switch event.Frequency {
		case "":
		case "DAILY", "WEEKLY", "MONTHLY":
			writeLine(&out, "RRULE:FREQ="+event.Frequency)
		default:
			return "", fmt.Errorf("invalid calendar frequency")
		}
		writeLine(&out, "SUMMARY:"+escapeText.Replace(event.Summary))
		out.WriteString("END:VEVENT\r\n")
	}
	out.WriteString("END:VCALENDAR\r\n")
	return out.String(), nil
}

func writeLine(out *strings.Builder, line string) {
	width := 0
	for _, r := range line {
		size := utf8.RuneLen(r)
		if width+size > 75 {
			out.WriteString("\r\n ")
			width = 1
		}
		out.WriteRune(r)
		width += size
	}
	out.WriteString("\r\n")
}
