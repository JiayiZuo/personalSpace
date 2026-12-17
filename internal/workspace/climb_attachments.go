package workspace

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/xml"
	"errors"
	"io"
	"mime"
	"net/http"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"
)

const climbUploadLimit = 2 << 20
const climbAccountLimit = 50 << 20

type climbAttachment struct {
	ID        string `json:"id"`
	Filename  string `json:"filename"`
	MediaType string `json:"mediaType"`
}

func climbRecord(kind string) bool {
	switch kind {
	case "climb_session", "climb_plan", "climb_route", "climb_attempt", "climb_wishlist", "note":
		return true
	default:
		return false
	}
}

func (s Server) addClimbAttachments(ctx context.Context, owner string, entries []record) error {
	index := make(map[string]int)
	for i, entry := range entries {
		if climbRecord(entry.Kind) {
			index[entry.ID] = i
		}
	}
	if len(index) == 0 {
		return nil
	}
	rows, err := s.DB.QueryContext(ctx, `SELECT a.id,a.filename,a.media_type,a.record_id FROM climb_attachments a
		JOIN records r ON r.id=a.record_id WHERE r.owner_id=? ORDER BY a.created_at,a.id`, owner)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var file climbAttachment
		var id string
		if err := rows.Scan(&file.ID, &file.Filename, &file.MediaType, &id); err != nil {
			return err
		}
		if i, ok := index[id]; ok {
			entries[i].ClimbAttachments = append(entries[i].ClimbAttachments, file)
		}
	}
	return rows.Err()
}

func climbMediaType(name string, data []byte) string {
	detected := http.DetectContentType(data)
	switch detected {
	case "image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf":
		return detected
	}
	if strings.EqualFold(filepath.Ext(name), ".docx") {
		pkg, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
		if err == nil {
			var document, types bool
			for _, entry := range pkg.File {
				document = document || entry.Name == "word/document.xml"
				types = types || entry.Name == "[Content_Types].xml"
			}
			if document && types {
				return docxMIME
			}
		}
	}
	if strings.EqualFold(filepath.Ext(name), ".txt") && detected == "text/plain; charset=utf-8" && utf8.Valid(data) {
		return detected
	}
	return ""
}

func (s Server) uploadClimbAttachment(w http.ResponseWriter, r *http.Request, owner string) {
	r.Body = http.MaxBytesReader(w, r.Body, climbUploadLimit+8192)
	reader, err := r.MultipartReader()
	if err != nil {
		fail(w, http.StatusBadRequest, "上传格式无效")
		return
	}
	part, err := reader.NextPart()
	if err != nil {
		fail(w, http.StatusBadRequest, "请选择文件")
		return
	}
	defer part.Close()
	name := part.FileName()
	if part.FormName() != "file" || name == "" || utf8.RuneCountInString(name) > 255 {
		fail(w, http.StatusBadRequest, "文件名无效")
		return
	}
	data, err := io.ReadAll(io.LimitReader(part, climbUploadLimit+1))
	if len(data) > climbUploadLimit {
		fail(w, http.StatusRequestEntityTooLarge, "攀岩附件不能超过 2 MB")
		return
	}
	if err != nil || len(data) == 0 {
		fail(w, http.StatusBadRequest, "无法读取文件")
		return
	}
	media := climbMediaType(name, data)
	if media == "" {
		fail(w, http.StatusUnsupportedMediaType, "支持 JPEG、PNG、GIF、WebP、PDF、DOCX 和 TXT")
		return
	}

	ctx := r.Context()
	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		fail(w, http.StatusInternalServerError, "无法保存附件")
		return
	}
	defer tx.Rollback()
	// Serialize the quota check across all climbing uploads by this account.
	var lockedOwner string
	if err := tx.QueryRowContext(ctx, "SELECT id FROM users WHERE id=? FOR UPDATE", owner).Scan(&lockedOwner); err != nil {
		fail(w, http.StatusInternalServerError, "无法保存附件")
		return
	}
	recordID := r.PathValue("id")
	var kind string
	err = tx.QueryRowContext(ctx, "SELECT kind FROM records WHERE owner_id=? AND id=? AND deleted_at IS NULL FOR UPDATE", owner, recordID).Scan(&kind)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && !climbRecord(kind)) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		fail(w, http.StatusInternalServerError, "无法保存附件")
		return
	}
	var count, size int
	err = tx.QueryRowContext(ctx, `SELECT COUNT(CASE WHEN a.record_id=? THEN 1 END), COALESCE(SUM(a.byte_size),0)
		FROM climb_attachments a JOIN records r ON r.id=a.record_id WHERE r.owner_id=?`, recordID, owner).Scan(&count, &size)
	if err != nil {
		fail(w, http.StatusInternalServerError, "无法保存附件")
		return
	}
	if count >= 10 || size+len(data) > climbAccountLimit {
		fail(w, http.StatusConflict, "已达到附件上限：每条记录 10 个，每个账户 50 MB")
		return
	}
	var random [16]byte
	rand.Read(random[:])
	file := climbAttachment{ID: hex.EncodeToString(random[:]), Filename: name, MediaType: media}
	_, err = tx.ExecContext(ctx, "INSERT INTO climb_attachments (id,record_id,filename,media_type,byte_size,file_data) VALUES (?,?,?,?,?,?)",
		file.ID, recordID, name, media, len(data), data)
	if err != nil || tx.Commit() != nil {
		fail(w, http.StatusInternalServerError, "无法保存附件")
		return
	}
	reply(w, http.StatusCreated, file)
}

func (s Server) getClimbAttachment(w http.ResponseWriter, r *http.Request, owner string) {
	var name, media string
	var data []byte
	err := s.DB.QueryRowContext(r.Context(), `SELECT a.filename,a.media_type,a.file_data FROM climb_attachments a
		JOIN records r ON r.id=a.record_id WHERE a.id=? AND r.owner_id=? AND r.deleted_at IS NULL`,
		r.PathValue("id"), owner).Scan(&name, &media, &data)
	if errors.Is(err, sql.ErrNoRows) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		fail(w, http.StatusInternalServerError, "读取攀岩附件失败")
		return
	}
	disposition := "attachment"
	if r.URL.Query().Get("preview") == "1" && media == docxMIME {
		preview, err := wordPreview(data)
		if err != nil {
			fail(w, http.StatusUnprocessableEntity, "无法预览 Word 正文")
			return
		}
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		_, _ = io.WriteString(w, preview)
		return
	}
	if r.URL.Query().Get("preview") == "1" && (strings.HasPrefix(media, "image/") || media == "application/pdf" || strings.HasPrefix(media, "text/plain")) {
		disposition = "inline"
	}
	w.Header().Set("Content-Type", media)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Disposition", mime.FormatMediaType(disposition, map[string]string{"filename": name}))
	http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(data))
}

func wordPreview(data []byte) (string, error) {
	archive, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return "", err
	}
	document, err := archive.Open("word/document.xml")
	if err != nil {
		return "", err
	}
	defer document.Close()
	decoder := xml.NewDecoder(io.LimitReader(document, 8<<20))
	var preview strings.Builder
	for {
		token, err := decoder.Token()
		if err == io.EOF {
			return preview.String(), nil
		}
		if err != nil {
			return "", err
		}
		switch element := token.(type) {
		case xml.StartElement:
			switch element.Name.Local {
			case "t":
				var value string
				if err := decoder.DecodeElement(&value, &element); err != nil {
					return "", err
				}
				preview.WriteString(value)
			case "tab":
				preview.WriteByte('\t')
			case "br":
				preview.WriteByte('\n')
			}
		case xml.EndElement:
			if element.Name.Local == "p" {
				preview.WriteByte('\n')
			}
		}
	}
}

func (s Server) deleteClimbAttachment(w http.ResponseWriter, r *http.Request, owner string) {
	result, err := s.DB.ExecContext(r.Context(), `DELETE FROM climb_attachments WHERE id=? AND record_id IN
		(SELECT id FROM records WHERE owner_id=? AND deleted_at IS NULL)`, r.PathValue("id"), owner)
	if changed(w, result, err) {
		w.WriteHeader(http.StatusNoContent)
	}
}
