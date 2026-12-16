package workspace

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

const googlePath = "/api/v1/google-calendar"

var googleHTTP = &http.Client{Timeout: 12 * time.Second}

func googleEnabled() bool {
	return os.Getenv("GOOGLE_CLIENT_ID") != "" && os.Getenv("GOOGLE_CLIENT_SECRET") != ""
}

func googleCipher() cipher.AEAD {
	key := sha256.Sum256([]byte("personalspace/google-calendar/" + os.Getenv("GOOGLE_CLIENT_SECRET")))
	block, _ := aes.NewCipher(key[:])
	gcm, _ := cipher.NewGCMWithRandomNonce(block)
	return gcm
}

func (s Server) googleStatus(w http.ResponseWriter, r *http.Request, owner string) {
	enabled := googleEnabled()
	var connected bool
	if enabled {
		err := s.DB.QueryRowContext(r.Context(), "SELECT EXISTS(SELECT 1 FROM google_calendar_connections WHERE owner_id=?)", owner).Scan(&connected)
		if err != nil {
			fail(w, 500, "无法读取 Google 日历绑定")
			return
		}
	}
	reply(w, 200, map[string]bool{"enabled": enabled, "connected": connected})
}

func (s Server) googleConnect(w http.ResponseWriter, r *http.Request, owner string) {
	if !googleEnabled() {
		fail(w, 503, "Google 日历尚未配置")
		return
	}
	var random [32]byte
	rand.Read(random[:])
	state := hex.EncodeToString(random[:])
	if err := s.Redis.Set(r.Context(), "google-calendar:"+state, owner, 10*time.Minute).Err(); err != nil {
		fail(w, 503, "无法发起 Google 日历授权")
		return
	}
	query := url.Values{
		"client_id": {os.Getenv("GOOGLE_CLIENT_ID")}, "response_type": {"code"},
		"redirect_uri": {s.Origin + googlePath + "/callback"}, "state": {state},
		"scope":       {"https://www.googleapis.com/auth/calendar.events.owned"},
		"access_type": {"offline"}, "prompt": {"consent"},
	}
	reply(w, 200, map[string]string{"url": "https://accounts.google.com/o/oauth2/v2/auth?" + query.Encode()})
}

type googleTokens struct {
	Access  string `json:"access_token"`
	Refresh string `json:"refresh_token"`
}

func googleToken(ctx context.Context, form url.Values) (googleTokens, error) {
	form.Set("client_id", os.Getenv("GOOGLE_CLIENT_ID"))
	form.Set("client_secret", os.Getenv("GOOGLE_CLIENT_SECRET"))
	req, err := http.NewRequestWithContext(ctx, "POST", "https://oauth2.googleapis.com/token", strings.NewReader(form.Encode()))
	if err != nil {
		return googleTokens{}, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := googleHTTP.Do(req)
	if err != nil {
		return googleTokens{}, err
	}
	defer res.Body.Close()
	var tokens googleTokens
	if res.StatusCode != 200 {
		return tokens, errors.New("Google rejected the token request")
	}
	err = json.NewDecoder(res.Body).Decode(&tokens)
	return tokens, err
}

func (s Server) googleCallback(w http.ResponseWriter, r *http.Request, owner string) {
	result := "error"
	defer func() { http.Redirect(w, r, "/?google-calendar="+result, http.StatusSeeOther) }()
	state := r.URL.Query().Get("state")
	if !googleEnabled() || len(state) != 64 {
		return
	}
	bound, err := s.Redis.GetDel(r.Context(), "google-calendar:"+state).Result()
	if err != nil || bound != owner || r.URL.Query().Get("code") == "" {
		return
	}
	tokens, err := googleToken(r.Context(), url.Values{"grant_type": {"authorization_code"},
		"code": {r.URL.Query().Get("code")}, "redirect_uri": {s.Origin + googlePath + "/callback"}})
	if err != nil || tokens.Refresh == "" {
		return
	}
	secret := googleCipher().Seal(nil, nil, []byte(tokens.Refresh), []byte(owner))
	_, err = s.DB.ExecContext(r.Context(), "INSERT INTO google_calendar_connections (owner_id,refresh_token) VALUES (?,?) ON DUPLICATE KEY UPDATE refresh_token=VALUES(refresh_token)", owner, secret)
	if err == nil {
		result = "connected"
	}
}

func (s Server) googleDisconnect(w http.ResponseWriter, r *http.Request, owner string) {
	if _, err := s.DB.ExecContext(r.Context(), "DELETE FROM google_calendar_connections WHERE owner_id=?", owner); err != nil {
		fail(w, 500, "解除绑定失败")
		return
	}
	w.WriteHeader(204)
}

func (s Server) googleImport(w http.ResponseWriter, r *http.Request, owner string) {
	if !googleEnabled() {
		fail(w, 503, "Google 日历尚未配置")
		return
	}
	ctx := r.Context()
	var entry record
	var raw, secret []byte
	entry.ID = r.PathValue("id")
	err := s.DB.QueryRowContext(ctx, "SELECT title,body,properties FROM records WHERE id=? AND owner_id=? AND kind='event' AND deleted_at IS NULL", entry.ID, owner).Scan(&entry.Title, &entry.Body, &raw)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, 404, "记录不存在")
		return
	}
	if err != nil || json.Unmarshal(raw, &entry.Properties) != nil {
		fail(w, 500, "无法读取日程")
		return
	}
	event, valid := calendarEvent(entry, time.Now())
	if !valid {
		fail(w, 400, "日程日期无效")
		return
	}
	err = s.DB.QueryRowContext(ctx, "SELECT refresh_token FROM google_calendar_connections WHERE owner_id=?", owner).Scan(&secret)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, 409, "请先绑定 Google 日历")
		return
	}
	if err != nil {
		fail(w, 500, "无法读取 Google 日历绑定")
		return
	}
	refresh, err := googleCipher().Open(nil, nil, secret, []byte(owner))
	if err != nil {
		fail(w, 409, "请重新绑定 Google 日历")
		return
	}
	tokens, err := googleToken(ctx, url.Values{"grant_type": {"refresh_token"}, "refresh_token": {string(refresh)}})
	if err != nil || tokens.Access == "" {
		fail(w, 502, "Google 日历授权失败，请重新绑定后重试")
		return
	}
	eventID := sha256.Sum256([]byte("personalspace:" + owner + ":" + entry.ID))
	payload := map[string]any{"id": hex.EncodeToString(eventID[:]), "summary": entry.Title, "description": vocabularyPlainText(entry.Body)}
	if event.AllDay {
		payload["start"] = map[string]string{"date": event.Start.Format(time.DateOnly)}
		payload["end"] = map[string]string{"date": event.End.Format(time.DateOnly)}
	} else {
		timezone := "UTC"
		_ = s.DB.QueryRowContext(ctx, "SELECT timezone FROM user_preferences WHERE owner_id=?", owner).Scan(&timezone)
		payload["start"] = map[string]string{"dateTime": event.Start.Format(time.RFC3339), "timeZone": timezone}
		payload["end"] = map[string]string{"dateTime": event.End.Format(time.RFC3339), "timeZone": timezone}
	}
	if event.Frequency != "" {
		payload["recurrence"] = []string{"RRULE:FREQ=" + event.Frequency}
	}
	data, _ := json.Marshal(payload)
	req, _ := http.NewRequestWithContext(ctx, "POST", "https://www.googleapis.com/calendar/v3/calendars/primary/events", bytes.NewReader(data))
	req.Header.Set("Authorization", "Bearer "+tokens.Access)
	req.Header.Set("Content-Type", "application/json")
	res, err := googleHTTP.Do(req)
	if err != nil {
		fail(w, 502, "导入 Google 日历失败")
		return
	}
	defer res.Body.Close()
	if res.StatusCode == 409 {
		reply(w, 200, map[string]bool{"alreadyImported": true})
		return
	}
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		fail(w, 502, "导入 Google 日历失败")
		return
	}
	reply(w, 200, map[string]bool{"alreadyImported": false})
}
