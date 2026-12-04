package workspace

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"
)

func (s Server) importRecords(w http.ResponseWriter, r *http.Request, owner string) {
	var entries []record
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<20))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&entries); err != nil || dec.Decode(new(any)) != io.EOF || len(entries) == 0 || len(entries) > 5000 {
		fail(w, http.StatusBadRequest, "请选择有效的 JSON 导出文件")
		return
	}
	ids := make(map[string]string, len(entries))
	for _, entry := range entries {
		_, dateErr := time.Parse(time.DateOnly, entry.Date)
		if entry.ID == "" || ids[entry.ID] != "" || !kinds[entry.Kind] ||
			strings.TrimSpace(entry.Title) == "" || utf8.RuneCountInString(entry.Title) > 200 ||
			len(entry.Body) > 60000 || len(entry.Properties) > 35 || (entry.Date != "" && dateErr != nil) {
			fail(w, http.StatusBadRequest, "导入文件包含无效记录")
			return
		}
		if entry.Kind == "event" {
			if _, ok := calendarEvent(entry, time.Now()); !ok {
				fail(w, http.StatusBadRequest, "导入文件包含无效日程")
				return
			}
		}
		if entry.Kind == "climb_session" && !validClimbCounts(entry.Properties) {
			fail(w, http.StatusBadRequest, "请检查等级和数量：按等级合计不能超过完攀总数，完攀数不能超过尝试数")
			return
		}
		if entry.Kind == "climb_attempt" || entry.Kind == "climb_route" {
			grade, ok := normalizeGrade(entry.Properties["discipline"], entry.Properties["grade"])
			if !ok {
				fail(w, http.StatusBadRequest, "导入文件包含无效攀岩等级")
				return
			}
			entry.Properties["grade"] = grade
		}
		var secret [16]byte
		rand.Read(secret[:])
		ids[entry.ID] = hex.EncodeToString(secret[:])
	}
	tx, err := s.DB.BeginTx(r.Context(), nil)
	if err != nil {
		fail(w, http.StatusInternalServerError, "导入失败")
		return
	}
	defer tx.Rollback()
	for _, entry := range entries {
		if entry.Properties == nil {
			entry.Properties = map[string]string{}
		}
		delete(entry.Properties, "visibility")
		for key := range related[entry.Kind] {
			var mapped []string
			for _, id := range strings.Split(entry.Properties[key], ",") {
				if value := ids[id]; value != "" {
					mapped = append(mapped, value)
				}
			}
			entry.Properties[key] = strings.Join(mapped, ",")
		}
		properties, err := json.Marshal(entry.Properties)
		if err == nil {
			_, err = tx.ExecContext(r.Context(), "INSERT INTO records (id,owner_id,kind,title,body,record_date,properties) VALUES (?,?,?,?,?,NULLIF(?,''),?)",
				ids[entry.ID], owner, entry.Kind, entry.Title, entry.Body, entry.Date, properties)
		}
		if err != nil {
			fail(w, http.StatusInternalServerError, "导入失败")
			return
		}
	}
	if err := tx.Commit(); err != nil {
		fail(w, http.StatusInternalServerError, "导入失败")
		return
	}
	reply(w, http.StatusCreated, map[string]int{"imported": len(entries)})
}
