package workspace

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"io"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"time"
	"unicode/utf8"
)

const uploadLimit = 20 << 20

type attachment struct {
	ID       string `json:"id"`
	Filename string `json:"filename"`
}

func (s Server) addAttachments(ctx context.Context, owner string, entries []record) error {
	index := make(map[string]int, len(entries))
	for i, entry := range entries {
		index[entry.ID] = i
	}
	rows, err := s.DB.QueryContext(ctx, `SELECT a.id,a.filename,a.record_id
		FROM attachments a JOIN records r ON r.id=a.record_id WHERE r.owner_id=? ORDER BY a.id`, owner)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var file attachment
		var recordID string
		if err := rows.Scan(&file.ID, &file.Filename, &recordID); err != nil {
			return err
		}
		if i, ok := index[recordID]; ok {
			entries[i].Attachments = append(entries[i].Attachments, file)
		}
	}
	return rows.Err()
}

func (s Server) upload(w http.ResponseWriter, r *http.Request, owner string) {
	var recordID string
	if err := s.DB.QueryRowContext(r.Context(), "SELECT id FROM records WHERE owner_id=? AND id=? AND deleted_at IS NULL", owner, r.PathValue("id")).Scan(&recordID); err != nil {
		fail(w, http.StatusNotFound, "记录不存在")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, uploadLimit+8192)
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
	var sample [512]byte
	n, err := io.ReadFull(part, sample[:])
	if err != nil && err != io.ErrUnexpectedEOF {
		fail(w, http.StatusBadRequest, "无法读取文件")
		return
	}
	mediaType := http.DetectContentType(sample[:n])
	switch mediaType {
	case "image/jpeg", "image/png", "image/gif", "image/webp", "video/mp4", "application/pdf":
	default:
		fail(w, http.StatusUnsupportedMediaType, "支持 JPEG、PNG、GIF、WebP、MP4 和 PDF")
		return
	}
	var random [16]byte
	rand.Read(random[:])
	id := hex.EncodeToString(random[:])
	path := filepath.Join(s.AttachmentRoot, id)
	file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		fail(w, http.StatusInternalServerError, "无法保存附件")
		return
	}
	complete := false
	defer func() {
		if !complete || s.CloudAttachments != nil {
			os.Remove(path)
		}
	}()
	size, copyErr := io.Copy(file, io.LimitReader(io.MultiReader(bytes.NewReader(sample[:n]), part), uploadLimit+1))
	closeErr := file.Close()
	if size > uploadLimit {
		fail(w, http.StatusRequestEntityTooLarge, "附件不能超过 20 MB")
		return
	}
	if copyErr != nil || closeErr != nil {
		fail(w, http.StatusInternalServerError, "无法保存附件")
		return
	}
	if s.CloudAttachments != nil {
		staged, err := os.Open(path)
		if err != nil {
			fail(w, http.StatusInternalServerError, "无法读取待上传附件")
			return
		}
		err = s.CloudAttachments.put(r.Context(), id, mediaType, staged, size)
		staged.Close()
		if err != nil {
			fail(w, http.StatusBadGateway, "云附件上传失败")
			return
		}
		defer func() {
			if !complete {
				ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
				defer cancel()
				_ = s.CloudAttachments.remove(ctx, id)
			}
		}()
	}
	result, err := s.DB.ExecContext(r.Context(), `INSERT INTO attachments(id,record_id,filename,media_type)
		SELECT ?,id,?,? FROM records WHERE id=? AND owner_id=? AND deleted_at IS NULL`, id, name, mediaType, recordID, owner)
	if !changed(w, result, err) {
		return
	}
	complete = true
	reply(w, http.StatusCreated, attachment{ID: id, Filename: name})
}

func (s Server) downloadAttachment(w http.ResponseWriter, r *http.Request, owner string) {
	var id, name, mediaType string
	err := s.DB.QueryRowContext(r.Context(), `SELECT a.id,a.filename,a.media_type FROM attachments a
		JOIN records r ON r.id=a.record_id WHERE a.id=? AND r.owner_id=? AND r.deleted_at IS NULL`, r.PathValue("id"), owner).
		Scan(&id, &name, &mediaType)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", mediaType)
	w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": name}))
	if s.CloudAttachments != nil {
		body, err := s.CloudAttachments.open(r.Context(), id)
		if err != nil {
			w.Header().Del("Content-Disposition")
			w.Header().Del("Content-Type")
			http.NotFound(w, r)
			return
		}
		defer body.Close()
		_, _ = io.Copy(w, body)
		return
	}
	http.ServeFile(w, r, filepath.Join(s.AttachmentRoot, id))
}
