package workspace

import (
	"bytes"
	"database/sql"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
)

func profileImageLimit(slot string) int64 {
	switch slot {
	case "avatar":
		return 512 << 10
	case "cover":
		return 2 << 20
	default:
		return 0
	}
}

func (s Server) listProfileImages(w http.ResponseWriter, r *http.Request, owner string) {
	rows, err := s.DB.QueryContext(r.Context(), "SELECT slot FROM profile_images WHERE owner_id=?", owner)
	if err != nil {
		fail(w, http.StatusInternalServerError, "读取图片信息失败")
		return
	}
	defer rows.Close()
	slots := map[string]bool{"avatar": false, "cover": false}
	for rows.Next() {
		var slot string
		if err := rows.Scan(&slot); err != nil {
			fail(w, http.StatusInternalServerError, "读取图片信息失败")
			return
		}
		slots[slot] = true
	}
	if rows.Err() != nil {
		fail(w, http.StatusInternalServerError, "读取图片信息失败")
		return
	}
	reply(w, http.StatusOK, slots)
}

func (s Server) saveProfileImage(w http.ResponseWriter, r *http.Request, owner string) {
	slot := r.PathValue("slot")
	limit := profileImageLimit(slot)
	if limit == 0 {
		http.NotFound(w, r)
		return
	}
	if r.ContentLength > limit {
		fail(w, http.StatusRequestEntityTooLarge, "图片超出大小限制")
		return
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, limit))
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		fail(w, http.StatusRequestEntityTooLarge, "图片超出大小限制")
		return
	}
	if err != nil {
		fail(w, http.StatusBadRequest, "无法读取图片")
		return
	}
	config, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || (format != "jpeg" && format != "png") {
		fail(w, http.StatusUnsupportedMediaType, "请选择有效的 JPEG 或 PNG 图片")
		return
	}
	if config.Width < 1 || config.Height < 1 || config.Width > 6000 || config.Height > 6000 {
		fail(w, http.StatusBadRequest, "图片宽高必须在 1 至 6000 像素之间")
		return
	}
	mediaType := "image/" + format
	_, err = s.DB.ExecContext(r.Context(), `INSERT INTO profile_images (owner_id, slot, media_type, image_data)
		VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE media_type=?, image_data=?`,
		owner, slot, mediaType, data, mediaType, data)
	if err != nil {
		fail(w, http.StatusInternalServerError, "保存图片失败")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s Server) deleteProfileImage(w http.ResponseWriter, r *http.Request, owner string) {
	slot := r.PathValue("slot")
	if profileImageLimit(slot) == 0 {
		http.NotFound(w, r)
		return
	}
	if _, err := s.DB.ExecContext(r.Context(), "DELETE FROM profile_images WHERE owner_id=? AND slot=?", owner, slot); err != nil {
		fail(w, http.StatusInternalServerError, "移除图片失败")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s Server) getProfileImage(w http.ResponseWriter, r *http.Request, owner string) {
	slot := r.PathValue("slot")
	if profileImageLimit(slot) == 0 {
		http.NotFound(w, r)
		return
	}
	serveProfileImage(w, r, s.DB.QueryRowContext(r.Context(),
		"SELECT media_type, image_data FROM profile_images WHERE owner_id=? AND slot=?", owner, slot))
}

func (s Server) publicProfileImage(w http.ResponseWriter, r *http.Request) {
	handle, slot := r.PathValue("handle"), r.PathValue("slot")
	if !validHandle.MatchString(handle) || profileImageLimit(slot) == 0 {
		http.NotFound(w, r)
		return
	}
	serveProfileImage(w, r, s.DB.QueryRowContext(r.Context(), `SELECT i.media_type, i.image_data FROM profile_images i
		JOIN profiles p ON p.owner_id=i.owner_id WHERE p.handle=? AND p.discoverable=TRUE AND i.slot=?`, handle, slot))
}

func serveProfileImage(w http.ResponseWriter, r *http.Request, row *sql.Row) {
	var mediaType string
	var data []byte
	if err := row.Scan(&mediaType, &data); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			http.NotFound(w, r)
		} else {
			fail(w, http.StatusInternalServerError, "读取图片失败")
		}
		return
	}
	w.Header().Set("Content-Type", mediaType)
	if r.Method != http.MethodHead {
		_, _ = w.Write(data)
	}
}
