package workspace

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"time"
)

func (s Server) scheduleTask(w http.ResponseWriter, r *http.Request, owner string) {
	var input struct {
		Today string `json:"today"`
	}
	if !decode(w, r, &input) {
		return
	}
	if _, err := time.Parse(time.DateOnly, input.Today); err != nil {
		fail(w, http.StatusBadRequest, "日期无效")
		return
	}
	ctx := r.Context()
	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		fail(w, http.StatusInternalServerError, "无法加入日程")
		return
	}
	defer tx.Rollback()

	taskID := r.PathValue("id")
	var title, body, date string
	var properties []byte
	// Serialize scheduling requests for this task, including requests from other tabs.
	err = tx.QueryRowContext(ctx, `SELECT title,body,COALESCE(DATE_FORMAT(record_date,'%Y-%m-%d'),''),properties
		FROM records WHERE owner_id=? AND id=? AND kind='task' AND deleted_at IS NULL FOR UPDATE`, owner, taskID).
		Scan(&title, &body, &date, &properties)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "找不到任务")
		return
	}
	var taskProperties map[string]string
	if err != nil || json.Unmarshal(properties, &taskProperties) != nil {
		fail(w, http.StatusInternalServerError, "无法加入日程")
		return
	}

	var existing string
	err = tx.QueryRowContext(ctx, `SELECT id FROM records
		WHERE owner_id=? AND kind='event' AND deleted_at IS NULL AND JSON_UNQUOTE(JSON_EXTRACT(properties,'$.task'))=?
		ORDER BY id LIMIT 1 FOR UPDATE`, owner, taskID).Scan(&existing)
	if err == nil {
		reply(w, http.StatusOK, map[string]string{"id": existing})
		return
	}
	if !errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusInternalServerError, "无法查询关联日程")
		return
	}
	if date == "" {
		date = input.Today
	}
	day, err := time.Parse(time.DateOnly, date)
	if err != nil {
		fail(w, http.StatusBadRequest, "任务日期无效")
		return
	}
	eventProperties := map[string]string{
		"task": taskID, "allDay": "是", "start": date,
		"end": day.AddDate(0, 0, 1).Format(time.DateOnly), "shared": "否",
	}
	if goal := taskProperties["goal"]; goal != "" {
		var activeGoal string
		err := tx.QueryRowContext(ctx, "SELECT id FROM records WHERE owner_id=? AND id=? AND kind='goal' AND deleted_at IS NULL", owner, goal).Scan(&activeGoal)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			fail(w, http.StatusInternalServerError, "无法读取关联目标")
			return
		}
		if err == nil {
			eventProperties["goal"] = activeGoal
		}
	}
	payload, _ := json.Marshal(eventProperties)
	var randomID [16]byte
	rand.Read(randomID[:])
	id := hex.EncodeToString(randomID[:])
	_, err = tx.ExecContext(ctx, `INSERT INTO records (id,owner_id,kind,title,body,record_date,properties)
		VALUES (?,?,'event',?,?,?,?)`, id, owner, title, body, date, payload)
	if err != nil || tx.Commit() != nil {
		fail(w, http.StatusInternalServerError, "无法加入日程")
		return
	}
	reply(w, http.StatusCreated, map[string]string{"id": id})
}
