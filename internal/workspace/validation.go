package workspace

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"regexp"
	"strconv"
	"strings"
)

func validClimbCounts(properties map[string]string) bool {
	tried, sent := strings.TrimSpace(properties["routesTried"]), strings.TrimSpace(properties["routesSent"])
	var triedCount, sentCount uint64
	var err error
	if tried != "" {
		triedCount, err = strconv.ParseUint(tried, 10, 31)
		if err != nil {
			return false
		}
	}
	hasGrades := false
	if raw := properties["routesByGrade"]; raw != "" {
		var rows []struct {
			Grade string `json:"grade"`
			Count string `json:"count"`
		}
		if json.Unmarshal([]byte(raw), &rows) != nil || len(rows) > 100 {
			return false
		}
		var graded uint64
		for _, row := range rows {
			if strings.TrimSpace(row.Grade) == "" && strings.TrimSpace(row.Count) == "" {
				continue
			}
			if _, ok := normalizeGrade(properties["discipline"], row.Grade); !ok {
				return false
			}
			count, err := strconv.ParseUint(strings.TrimSpace(row.Count), 10, 31)
			if err != nil {
				return false
			}
			hasGrades = true
			graded += count
		}
		if graded > 2147483647 {
			return false
		}
		if hasGrades {
			sentCount = graded
		}
	}
	if !hasGrades && sent != "" {
		sentCount, err = strconv.ParseUint(sent, 10, 31)
		if err != nil {
			return false
		}
	}
	return tried == "" || sentCount <= triedCount
}

var (
	boulderGrade = regexp.MustCompile(`^V(B|[0-9]{1,2})$`)
	routeGrade   = regexp.MustCompile(`^5\.(?:[0-9]|1[0-5][abcd]?)$`)
)

func normalizeGrade(discipline, grade string) (string, bool) {
	grade = strings.TrimSpace(grade)
	switch discipline {
	case "抱石":
		grade = strings.ToUpper(grade)
		return grade, boulderGrade.MatchString(grade)
	case "难度":
		grade = strings.ToLower(grade)
		return grade, routeGrade.MatchString(grade)
	default:
		return "", false
	}
}

var related = map[string]map[string]string{
	"goal":          {"parent": "goal"},
	"task":          {"goal": "goal", "source": "inspiration"},
	"event":         {"goal": "goal", "task": "task"},
	"climb_session": {"goal": "goal", "event": "event", "task": "task"},
	"climb_route":   {"session": "climb_session"},
	"climb_attempt": {"route": "climb_route", "session": "climb_session"},
	"journal":       {"goal": "goal", "session": "climb_session", "study": "study", "inspirations": "inspiration"},
	"inspiration":   {"journals": "journal"},
	"skill":         {"parent": "skill"},
	"note":          {"project": "project"},
	"study":         {"project": "project", "goal": "goal", "event": "event", "task": "task"},
	"look":          {"items": "garment", "makeup": "makeup_look"},
	"wear":          {"look": "look"},
	"makeup_look":   {"items": "beauty_product"},
	"beauty_use":    {"product": "beauty_product"},
}

var invalidLink = errors.New("invalid record link")

func (s Server) validateLinks(ctx context.Context, owner string, entry record) error {
	for key, kind := range related[entry.Kind] {
		value := entry.Properties[key]
		if value == "" {
			continue
		}
		targets := strings.Split(value, ",")
		multiple := key == "items" || key == "journals" || key == "inspirations" || (entry.Kind == "event" && key == "goal")
		if len(targets) > 30 || (!multiple && len(targets) != 1) {
			return invalidLink
		}
		for _, id := range targets {
			if len(id) != 32 || id == entry.ID {
				return invalidLink
			}
			var found string
			allowArchivedSource := entry.Kind == "event" && key == "task"
			err := s.DB.QueryRowContext(ctx, "SELECT id FROM records WHERE owner_id=? AND id=? AND kind=? AND (deleted_at IS NULL OR ?)", owner, id, kind, allowArchivedSource).Scan(&found)
			if errors.Is(err, sql.ErrNoRows) {
				return invalidLink
			}
			if err != nil {
				return err
			}
		}
	}
	return nil
}
