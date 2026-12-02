package workspace

import (
	"database/sql"
	"errors"
	"net/http"
	"time"
	_ "time/tzdata"
)

type preferences struct {
	Theme string `json:"theme"`
	Timezone string `json:"timezone"`
	Language string `json:"language"`
}

func (s Server) getPreferences(w http.ResponseWriter, r *http.Request, owner string) {
	var value preferences
	err := s.DB.QueryRowContext(r.Context(), "SELECT theme,timezone,language FROM user_preferences WHERE owner_id=?", owner).
		Scan(&value.Theme, &value.Timezone, &value.Language)
	if errors.Is(err, sql.ErrNoRows) {
		reply(w, http.StatusOK, nil)
		return
	}
	if err != nil {
		fail(w, http.StatusInternalServerError, "读取偏好设置失败")
		return
	}
	reply(w, http.StatusOK, value)
}

func (s Server) savePreferences(w http.ResponseWriter, r *http.Request, owner string) {
	var value preferences
	if !decode(w,r,&value) { return }
	switch value.Theme {
	case "purple", "blue", "yellow", "green":
	default:
		fail(w,http.StatusBadRequest,"无效的主题色")
		return
	}
	switch value.Language {
	case "zh-CN", "zh-TW", "en", "fr", "ja":
	default:
		fail(w,http.StatusBadRequest,"无效的语言")
		return
	}
	if _, err := time.LoadLocation(value.Timezone); err != nil || value.Timezone == "" || value.Timezone == "Local" || len(value.Timezone) > 100 {
		fail(w,http.StatusBadRequest,"无效的时区")
		return
	}
	_, err := s.DB.ExecContext(r.Context(), `INSERT INTO user_preferences (owner_id,theme,timezone,language)
		VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE theme=?,timezone=?,language=?`,
		owner,value.Theme,value.Timezone,value.Language,value.Theme,value.Timezone,value.Language)
	if err != nil {
		fail(w,http.StatusInternalServerError,"保存偏好设置失败")
		return
	}
	reply(w,http.StatusOK,value)
}
