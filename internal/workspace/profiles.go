package workspace

import (
	"database/sql"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/go-sql-driver/mysql"
)

var validHandle = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{2,23}$`)

type profile struct {
	Handle       string `json:"handle"`
	DisplayName  string `json:"displayName"`
	Bio          string `json:"bio"`
	Location     string `json:"location"`
	Discoverable bool   `json:"discoverable"`
}

func (p *profile) normalize() bool {
	p.Handle = strings.ToLower(strings.TrimSpace(p.Handle))
	p.DisplayName = strings.TrimSpace(p.DisplayName)
	p.Bio = strings.TrimSpace(p.Bio)
	p.Location = strings.TrimSpace(p.Location)
	return validHandle.MatchString(p.Handle) && p.DisplayName != "" &&
		utf8.RuneCountInString(p.DisplayName) <= 60 &&
		utf8.RuneCountInString(p.Bio) <= 500 && utf8.RuneCountInString(p.Location) <= 80
}

func (s Server) getProfile(w http.ResponseWriter, r *http.Request, owner string) {
	var p profile
	err := s.DB.QueryRowContext(r.Context(), `SELECT handle, display_name, bio, location, discoverable FROM profiles WHERE owner_id=?`, owner).
		Scan(&p.Handle, &p.DisplayName, &p.Bio, &p.Location, &p.Discoverable)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusInternalServerError, "读取资料失败")
		return
	}
	reply(w, http.StatusOK, p)
}

func (s Server) saveProfile(w http.ResponseWriter, r *http.Request, owner string) {
	var p profile
	if !decode(w, r, &p) {
		return
	}
	if !p.normalize() {
		fail(w, http.StatusBadRequest, "请填写昵称和 3–24 位字母、数字、下划线或连字符组成的用户名")
		return
	}
	// Restrict the update to the current owner even when a different account owns the handle.
	_, err := s.DB.ExecContext(r.Context(), `INSERT INTO profiles (owner_id, handle, display_name, bio, location, discoverable)
		VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE
		handle=IF(owner_id=?, ?, handle), display_name=IF(owner_id=?, ?, display_name),
		bio=IF(owner_id=?, ?, bio), location=IF(owner_id=?, ?, location), discoverable=IF(owner_id=?, ?, discoverable)`,
		owner, p.Handle, p.DisplayName, p.Bio, p.Location, p.Discoverable,
		owner, p.Handle, owner, p.DisplayName, owner, p.Bio, owner, p.Location, owner, p.Discoverable)
	var savedOwner string
	if err == nil {
		err = s.DB.QueryRowContext(r.Context(), "SELECT owner_id FROM profiles WHERE handle=?", p.Handle).Scan(&savedOwner)
	}
	var duplicate *mysql.MySQLError
	if (errors.As(err, &duplicate) && duplicate.Number == 1062) || (err == nil && savedOwner != owner) {
		fail(w, http.StatusConflict, "这个用户名已被使用")
		return
	}
	if err != nil {
		fail(w, http.StatusInternalServerError, "保存资料失败")
		return
	}
	reply(w, http.StatusOK, p)
}

func (s Server) searchPeople(w http.ResponseWriter, r *http.Request, _ string) {
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	if length := utf8.RuneCountInString(query); length < 1 || length > 60 {
		fail(w, http.StatusBadRequest, "请输入 1–60 个字符搜索用户")
		return
	}
	rows, err := s.DB.QueryContext(r.Context(), `SELECT handle, display_name, bio, location FROM profiles
		WHERE discoverable=TRUE AND (LOCATE(LOWER(?), handle)>0 OR LOCATE(LOWER(?), LOWER(display_name))>0)
		ORDER BY handle LIMIT 30`, query, query)
	if err != nil {
		fail(w, http.StatusInternalServerError, "搜索用户失败")
		return
	}
	defer rows.Close()
	results := []profile{}
	for rows.Next() {
		p := profile{Discoverable: true}
		if err := rows.Scan(&p.Handle, &p.DisplayName, &p.Bio, &p.Location); err != nil {
			fail(w, http.StatusInternalServerError, "搜索用户失败")
			return
		}
		results = append(results, p)
	}
	if rows.Err() != nil {
		fail(w, http.StatusInternalServerError, "搜索用户失败")
		return
	}
	reply(w, http.StatusOK, results)
}

type publicRecord struct {
	Kind  string `json:"kind"`
	Title string `json:"title"`
	Body  string `json:"body"`
	Date  string `json:"date"`
}

func (s Server) publicSpace(w http.ResponseWriter, r *http.Request) {
	handle := r.PathValue("handle")
	if !validHandle.MatchString(handle) {
		http.NotFound(w, r)
		return
	}
	// Resolve discoverability and public records in the same read snapshot.
	rows, err := s.DB.QueryContext(r.Context(), `SELECT p.handle, p.display_name, p.bio, p.location,
		EXISTS(SELECT 1 FROM profile_images i WHERE i.owner_id=p.owner_id AND i.slot='avatar'),
		EXISTS(SELECT 1 FROM profile_images i WHERE i.owner_id=p.owner_id AND i.slot='cover'),
		r.kind, r.title, r.body, DATE_FORMAT(r.record_date,'%Y-%m-%d')
		FROM profiles p LEFT JOIN records r ON r.owner_id=p.owner_id AND r.deleted_at IS NULL
			AND JSON_UNQUOTE(JSON_EXTRACT(r.properties, '$.visibility'))='public'
		WHERE p.handle=? AND p.discoverable=TRUE ORDER BY r.record_date DESC, r.updated_at DESC, r.id LIMIT 50`, handle)
	if err != nil {
		fail(w, http.StatusInternalServerError, "读取公开空间失败")
		return
	}
	defer rows.Close()
	response := struct {
		Profile profile        `json:"profile"`
		Records []publicRecord `json:"records"`
		Images  struct {
			Avatar bool `json:"avatar"`
			Cover  bool `json:"cover"`
		} `json:"images"`
	}{Records: []publicRecord{}}
	for rows.Next() {
		var k, title, body, date sql.NullString
		p := &response.Profile
		if err := rows.Scan(&p.Handle, &p.DisplayName, &p.Bio, &p.Location, &response.Images.Avatar, &response.Images.Cover, &k, &title, &body, &date); err != nil {
			fail(w, http.StatusInternalServerError, "读取公开空间失败")
			return
		}
		p.Discoverable = true
		if k.Valid {
			response.Records = append(response.Records, publicRecord{Kind: k.String, Title: title.String, Body: body.String, Date: date.String})
		}
	}
	if rows.Err() != nil {
		fail(w, http.StatusInternalServerError, "读取公开空间失败")
		return
	}
	if response.Profile.Handle == "" {
		http.NotFound(w, r)
		return
	}
	reply(w, http.StatusOK, response)
}
