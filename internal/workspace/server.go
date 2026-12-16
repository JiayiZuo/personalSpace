package workspace

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/mail"
	"strings"
	"time"

	"github.com/go-sql-driver/mysql"
	"github.com/redis/go-redis/v9"
	"golang.org/x/crypto/argon2"
	"personalspace/internal/planning/ical"
)

const sessionDuration = 7 * 24 * time.Hour

type Server struct {
	AttachmentsDisabled bool
	CloudAttachments    *S3Storage
	AttachmentRoot      string
	DB                  *sql.DB
	Redis               *redis.Client
	Origin              string
	SecureCookies       bool
}

func (s Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/capabilities", func(w http.ResponseWriter, _ *http.Request) {
		reply(w, http.StatusOK, map[string]bool{"attachments": !s.AttachmentsDisabled})
	})
	mux.HandleFunc("POST /api/v1/auth/register", s.register)
	mux.HandleFunc("POST /api/v1/auth/login", s.login)
	mux.HandleFunc("POST /api/v1/auth/logout", s.logout)
	mux.HandleFunc("GET /api/v1/auth/me", s.withOwner(func(w http.ResponseWriter, _ *http.Request, owner string) {
		reply(w, http.StatusOK, map[string]string{"id": owner})
	}))
	mux.HandleFunc("GET /api/v1/records", s.withOwner(s.list))
	mux.HandleFunc("GET /api/v1/google-calendar", s.withOwner(s.googleStatus))
	mux.HandleFunc("POST /api/v1/google-calendar/connect", s.withOwner(s.googleConnect))
	mux.HandleFunc("GET /api/v1/google-calendar/callback", s.withOwner(s.googleCallback))
	mux.HandleFunc("DELETE /api/v1/google-calendar", s.withOwner(s.googleDisconnect))
	mux.HandleFunc("POST /api/v1/records/{id}/google-calendar", s.withOwner(s.googleImport))
	mux.HandleFunc("POST /api/v1/records", s.withOwner(s.create))
	mux.HandleFunc("PUT /api/v1/records/{id}", s.withOwner(s.update))
	mux.HandleFunc("GET /api/v1/records/{id}/vocabulary.docx", s.withOwner(s.exportVocabulary))
	mux.HandleFunc("POST /api/v1/climbing/records/{id}/attachments", s.withOwner(s.uploadClimbAttachment))
	mux.HandleFunc("GET /api/v1/climbing/attachments/{id}", s.withOwner(s.getClimbAttachment))
	mux.HandleFunc("DELETE /api/v1/climbing/attachments/{id}", s.withOwner(s.deleteClimbAttachment))
	mux.HandleFunc("DELETE /api/v1/records/{id}", s.withOwner(s.remove))
	mux.HandleFunc("POST /api/v1/records/{id}/restore", s.withOwner(s.restore))
	mux.HandleFunc("DELETE /api/v1/records/{id}/trash", s.withOwner(s.purge))
	mux.HandleFunc("POST /api/v1/tasks/{id}/schedule", s.withOwner(s.scheduleTask))
	mux.HandleFunc("GET /api/v1/export", s.withOwner(s.export))
	mux.HandleFunc("GET /api/v1/profile", s.withOwner(s.getProfile))
	mux.HandleFunc("GET /api/v1/preferences", s.withOwner(s.getPreferences))
	mux.HandleFunc("PUT /api/v1/preferences", s.withOwner(s.savePreferences))
	mux.HandleFunc("PUT /api/v1/profile", s.withOwner(s.saveProfile))
	mux.HandleFunc("GET /api/v1/profile/images", s.withOwner(s.listProfileImages))
	mux.HandleFunc("GET /api/v1/profile/images/{slot}", s.withOwner(s.getProfileImage))
	mux.HandleFunc("PUT /api/v1/profile/images/{slot}", s.withOwner(s.saveProfileImage))
	mux.HandleFunc("DELETE /api/v1/profile/images/{slot}", s.withOwner(s.deleteProfileImage))
	mux.HandleFunc("GET /api/v1/people", s.withOwner(s.searchPeople))
	mux.HandleFunc("GET /api/v1/spaces/{handle}", s.publicSpace)
	mux.HandleFunc("GET /api/v1/spaces/{handle}/images/{slot}", s.publicProfileImage)
	mux.HandleFunc("POST /api/v1/import", s.withOwner(s.importRecords))
	if !s.AttachmentsDisabled {
		mux.HandleFunc("POST /api/v1/records/{id}/attachments", s.withOwner(s.upload))
		mux.HandleFunc("GET /api/v1/attachments/{id}", s.withOwner(s.downloadAttachment))
	}
	ical.Handler{DB: s.DB, Events: s.events, Owner: s.owner}.Register(mux)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "private, no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Header.Get("Origin") != s.Origin {
			fail(w, http.StatusForbidden, "请求来源无效")
			return
		}
		mux.ServeHTTP(w, r)
	})
}

type credentials struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func readCredentials(w http.ResponseWriter, r *http.Request) (credentials, bool) {
	var input credentials
	if !decode(w, r, &input) {
		return input, false
	}
	input.Email = strings.ToLower(strings.TrimSpace(input.Email))
	address, err := mail.ParseAddress(input.Email)
	if err != nil || address.Address != input.Email || len(input.Email) > 254 || len(input.Password) < 12 || len(input.Password) > 128 {
		fail(w, http.StatusBadRequest, "请输入有效邮箱和 12 至 128 字节的密码")
		return input, false
	}
	return input, true
}

func (s Server) authAllowed(w http.ResponseWriter, r *http.Request, email string) bool {
	digest := sha256.Sum256([]byte(email))
	count, err := s.Redis.Eval(r.Context(), `
		local count = redis.call("INCR", KEYS[1])
		if count == 1 then redis.call("EXPIRE", KEYS[1], 600) end
		return count
	`, []string{"ps:auth:" + hex.EncodeToString(digest[:])}).Int()
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "登录服务暂不可用")
		return false
	}
	if count > 15 {
		fail(w, http.StatusTooManyRequests, "操作过于频繁，请稍后再试")
		return false
	}
	return true
}

func (s Server) register(w http.ResponseWriter, r *http.Request) {
	input, ok := readCredentials(w, r)
	if !ok || !s.authAllowed(w, r, input.Email) {
		return
	}
	id := rand.Text()
	salt := make([]byte, 16)
	rand.Read(salt)
	hash := append(salt, passwordHash(input.Password, salt)...)
	_, err := s.DB.ExecContext(r.Context(), "INSERT INTO users (id,email,password_hash) VALUES (?,?,?)", id, input.Email, hex.EncodeToString(hash))
	var duplicate *mysql.MySQLError
	if errors.As(err, &duplicate) && duplicate.Number == 1062 {
		fail(w, http.StatusConflict, "邮箱已注册")
		return
	}
	if err != nil {
		fail(w, http.StatusInternalServerError, "注册失败")
		return
	}
	reply(w, http.StatusCreated, map[string]string{"id": id})
}

func passwordHash(password string, salt []byte) []byte {
	return argon2.IDKey([]byte(password), salt, 2, 32*1024, 1, 32)
}

func (s Server) login(w http.ResponseWriter, r *http.Request) {
	input, ok := readCredentials(w, r)
	if !ok || !s.authAllowed(w, r, input.Email) {
		return
	}
	var id, stored string
	err := s.DB.QueryRowContext(r.Context(), "SELECT id,password_hash FROM users WHERE email=?", input.Email).Scan(&id, &stored)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusInternalServerError, "登录失败")
		return
	}
	hash, err := hex.DecodeString(stored)
	if err != nil || len(hash) != 48 {
		hash = make([]byte, 48)
	}
	if subtle.ConstantTimeCompare(hash[16:], passwordHash(input.Password, hash[:16])) != 1 || id == "" {
		fail(w, http.StatusUnauthorized, "邮箱或密码错误")
		return
	}
	token := rand.Text()
	if err := s.Redis.Set(r.Context(), sessionKey(token), id, sessionDuration).Err(); err != nil {
		fail(w, http.StatusServiceUnavailable, "会话服务暂不可用")
		return
	}
	http.SetCookie(w, s.cookie(token, int(sessionDuration/time.Second)))
	reply(w, http.StatusOK, map[string]string{"id": id})
}

func (s Server) cookie(value string, maxAge int) *http.Cookie {
	return &http.Cookie{Name: "ps_session", Value: value, Path: "/", HttpOnly: true, Secure: s.SecureCookies, SameSite: http.SameSiteLaxMode, MaxAge: maxAge}
}

func sessionKey(token string) string {
	digest := sha256.Sum256([]byte(token))
	return "ps:session:" + hex.EncodeToString(digest[:])
}

func (s Server) logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie("ps_session"); err == nil {
		if err := s.Redis.Del(r.Context(), sessionKey(c.Value)).Err(); err != nil {
			fail(w, http.StatusServiceUnavailable, "退出失败，请重试")
			return
		}
	}
	http.SetCookie(w, s.cookie("", -1))
	w.WriteHeader(http.StatusNoContent)
}

func (s Server) owner(r *http.Request) (string, bool) {
	cookie, err := r.Cookie("ps_session")
	if err != nil {
		return "", false
	}
	id, err := s.Redis.Get(r.Context(), sessionKey(cookie.Value)).Result()
	return id, err == nil && id != ""
}

func (s Server) withOwner(next func(http.ResponseWriter, *http.Request, string)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		owner, ok := s.owner(r)
		if !ok {
			fail(w, http.StatusUnauthorized, "请先登录")
			return
		}
		next(w, r, owner)
	}
}

func decode(w http.ResponseWriter, r *http.Request, target any) bool {
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 128<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil || decoder.Decode(new(any)) != io.EOF {
		fail(w, http.StatusBadRequest, "请求内容无效")
		return false
	}
	return true
}

func reply(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(value)
}

func fail(w http.ResponseWriter, status int, message string) {
	reply(w, status, map[string]string{"message": message})
}

func (s Server) Ping(ctx context.Context) error {
	if err := s.DB.PingContext(ctx); err != nil {
		return err
	}
	return s.Redis.Ping(ctx).Err()
}
