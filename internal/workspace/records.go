package workspace

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"personalspace/internal/planning/ical"
)

var kinds = map[string]bool{
	"goal": true, "task": true, "event": true, "habit": true, "review": true,
	"climb_plan": true, "climb_session": true, "climb_attempt": true, "climb_route": true,
	"climb_wishlist": true,
	"year_plan": true,
	"skill":          true, "project": true, "resource": true, "note": true, "study": true, "card": true,
	"inspiration": true, "journal": true, "garment": true, "look": true, "wear": true,
	"beauty_product": true, "makeup_look": true, "beauty_use": true,
}

type record struct {
	ClimbAttachments []climbAttachment `json:"climbAttachments,omitempty"`
	Attachments      []attachment      `json:"attachments,omitempty"`
	ID               string            `json:"id,omitempty"`
	Kind             string            `json:"kind"`
	Title            string            `json:"title"`
	Body             string            `json:"body"`
	Date             string            `json:"date"`
	Properties       map[string]string `json:"properties"`
	Version          int               `json:"version"`
}

func readRecord(w http.ResponseWriter, r *http.Request) (record, bool) {
	var entry record
	if !decode(w, r, &entry) {
		return entry, false
	}
	entry.Title = strings.TrimSpace(entry.Title)
	_, dateErr := time.Parse(time.DateOnly, entry.Date)
	if !kinds[entry.Kind] || entry.Title == "" || utf8.RuneCountInString(entry.Title) > 200 ||
		len(entry.Body) > 60000 || len(entry.Properties) > 35 || (entry.Date != "" && dateErr != nil) {
		fail(w, http.StatusBadRequest, "请检查记录标题、日期和类型")
		return entry, false
	}
	if entry.Kind == "event" {
		if _, ok := calendarEvent(entry, time.Now()); !ok {
			fail(w, http.StatusBadRequest, "日程结束时间必须晚于开始时间")
			return entry, false
		}
		switch entry.Properties["repeat"] {
		case "", "不重复", "每日", "每周", "每月":
		default:
			fail(w, http.StatusBadRequest, "重复规则无效")
			return entry, false
		}
	}
	if entry.Kind == "climb_session" && !validClimbCounts(entry.Properties) {
		fail(w, http.StatusBadRequest, "请检查等级和数量：完攀数不能超过尝试数")
		return entry, false
	}
	if entry.Kind == "climb_attempt" || entry.Kind == "climb_route" {
		grade, ok := normalizeGrade(entry.Properties["discipline"], entry.Properties["grade"])
		if !ok {
			fail(w, http.StatusBadRequest, "抱石请输入 V 等级，难度请输入 YDS 等级")
			return entry, false
		}
		entry.Properties["grade"] = grade
	}
	if entry.Properties == nil {
		entry.Properties = map[string]string{}
	}
	return entry, true
}

func (s Server) records(ctx context.Context, owner, kind string, trash bool) ([]record, error) {
	query := "SELECT id,kind,title,body,COALESCE(DATE_FORMAT(record_date,'%Y-%m-%d'),''),properties,version FROM records WHERE owner_id=?"
	args := []any{owner}
	if trash {
		query += " AND deleted_at IS NOT NULL"
	} else {
		query += " AND deleted_at IS NULL"
	}
	if kind != "" {
		query += " AND kind=?"
		args = append(args, kind)
	}
	rows, err := s.DB.QueryContext(ctx, query+" ORDER BY record_date DESC, updated_at DESC", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	entries := []record{}
	for rows.Next() {
		var entry record
		var payload []byte
		if err := rows.Scan(&entry.ID, &entry.Kind, &entry.Title, &entry.Body, &entry.Date, &payload, &entry.Version); err != nil {
			return nil, err
		}
		if err := json.Unmarshal(payload, &entry.Properties); err != nil {
			return nil, err
		}
		entries = append(entries, entry)
	}
	return entries, rows.Err()
}

func (s Server) list(w http.ResponseWriter, r *http.Request, owner string) {
	query := r.URL.Query()
	entries, err := s.records(r.Context(), owner, query.Get("kind"), query.Get("trash") == "true")
	if err != nil {
		fail(w, http.StatusInternalServerError, "读取记录失败")
		return
	}
	if !s.AttachmentsDisabled {
		if err = s.addAttachments(r.Context(), owner, entries); err != nil {
			fail(w, http.StatusInternalServerError, "读取附件失败")
			return
		}
	}
	if err = s.addClimbAttachments(r.Context(), owner, entries); err != nil {
		fail(w, http.StatusInternalServerError, "读取攀岩附件失败")
		return
	}
	reply(w, http.StatusOK, entries)
}

func (s Server) create(w http.ResponseWriter, r *http.Request, owner string) {
	entry, ok := readRecord(w, r)
	if !ok {
		return
	}
	var id [16]byte
	rand.Read(id[:])
	entry.ID = hex.EncodeToString(id[:])
	entry.Version = 1
	if !s.checkLinks(w, r, owner, entry) {
		return
	}
	payload, _ := json.Marshal(entry.Properties)
	_, err := s.DB.ExecContext(r.Context(), "INSERT INTO records (id,owner_id,kind,title,body,record_date,properties) VALUES (?,?,?,?,?,NULLIF(?,''),?)",
		entry.ID, owner, entry.Kind, entry.Title, entry.Body, entry.Date, payload)
	if err != nil {
		fail(w, http.StatusInternalServerError, "保存记录失败")
		return
	}
	reply(w, http.StatusCreated, entry)
}

func (s Server) update(w http.ResponseWriter, r *http.Request, owner string) {
	entry, ok := readRecord(w, r)
	if !ok {
		return
	}
	entry.ID = r.PathValue("id")
	if !s.checkLinks(w, r, owner, entry) {
		return
	}
	payload, _ := json.Marshal(entry.Properties)
	result, err := s.DB.ExecContext(r.Context(), "UPDATE records SET title=?,body=?,record_date=NULLIF(?,''),properties=?,version=version+1 WHERE owner_id=? AND id=? AND kind=? AND version=? AND deleted_at IS NULL",
		entry.Title, entry.Body, entry.Date, payload, owner, entry.ID, entry.Kind, entry.Version)
	if !changed(w, result, err) {
		return
	}
	entry.Version++
	reply(w, http.StatusOK, entry)
}

func changed(w http.ResponseWriter, result sql.Result, err error) bool {
	if err == nil {
		var count int64
		count, err = result.RowsAffected()
		if err == nil && count == 0 {
			fail(w, http.StatusConflict, "记录不存在或已变化，请刷新")
			return false
		}
	}
	if err != nil {
		fail(w, http.StatusInternalServerError, "更新记录失败")
		return false
	}
	return true
}

func (s Server) checkLinks(w http.ResponseWriter, r *http.Request, owner string, entry record) bool {
	err := s.validateLinks(r.Context(), owner, entry)
	if err == nil {
		return true
	}
	if errors.Is(err, invalidLink) {
		fail(w, http.StatusBadRequest, "关联目标无效或已被删除")
	} else {
		fail(w, http.StatusInternalServerError, "无法检查关联记录")
	}
	return false
}

func (s Server) remove(w http.ResponseWriter, r *http.Request, owner string) {
	result, err := s.DB.ExecContext(r.Context(), "UPDATE records SET deleted_at=CURRENT_TIMESTAMP(6),version=version+1 WHERE owner_id=? AND id=? AND deleted_at IS NULL", owner, r.PathValue("id"))
	if changed(w, result, err) {
		w.WriteHeader(http.StatusNoContent)
	}
}

func (s Server) restore(w http.ResponseWriter, r *http.Request, owner string) {
	result, err := s.DB.ExecContext(r.Context(), "UPDATE records SET deleted_at=NULL,properties=JSON_REMOVE(properties,'$.visibility'),version=version+1 WHERE owner_id=? AND id=? AND deleted_at IS NOT NULL", owner, r.PathValue("id"))
	if changed(w, result, err) {
		w.WriteHeader(http.StatusNoContent)
	}
}

func (s Server) export(w http.ResponseWriter, r *http.Request, owner string) {
	entries, err := s.records(r.Context(), owner, "", false)
	if err != nil {
		fail(w, http.StatusInternalServerError, "导出失败")
		return
	}
	w.Header().Set("Content-Disposition", `attachment; filename="personal-space.json"`)
	reply(w, http.StatusOK, entries)
}

func calendarEvent(entry record, updated time.Time) (ical.Event, bool) {
	event := ical.Event{UID: entry.ID + "@personal-space", Summary: entry.Title, Updated: updated, AllDay: entry.Properties["allDay"] == "是"}
	format := time.RFC3339
	if event.AllDay {
		format = time.DateOnly
	}
	start, err := time.Parse(format, entry.Properties["start"])
	if err != nil {
		return event, false
	}
	end, err := time.Parse(format, entry.Properties["end"])
	if err != nil || !end.After(start) {
		return event, false
	}
	event.Start, event.End = start, end
	switch entry.Properties["repeat"] {
	case "每日":
		event.Frequency = "DAILY"
	case "每周":
		event.Frequency = "WEEKLY"
	case "每月":
		event.Frequency = "MONTHLY"
	}
	return event, true
}

func (s Server) events(ctx context.Context, owner string, from, to time.Time, sharedOnly bool) ([]ical.Event, error) {
	rows, err := s.DB.QueryContext(ctx, "SELECT id,title,properties,UNIX_TIMESTAMP(updated_at) FROM records WHERE owner_id=? AND kind='event' AND deleted_at IS NULL", owner)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var events []ical.Event
	for rows.Next() {
		var item record
		var payload []byte
		var epoch float64
		if err := rows.Scan(&item.ID, &item.Title, &payload, &epoch); err != nil {
			return nil, err
		}
		if err := json.Unmarshal(payload, &item.Properties); err != nil {
			return nil, err
		}
		if sharedOnly && item.Properties["shared"] != "是" {
			continue
		}
		event, ok := calendarEvent(item, time.Unix(int64(epoch), 0))
		if ok && event.Start.Before(to) && (event.End.After(from) || event.Frequency != "") {
			events = append(events, event)
		}
	}
	return events, rows.Err()
}
