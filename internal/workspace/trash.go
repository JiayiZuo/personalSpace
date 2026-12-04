package workspace

import (
	"context"
	"database/sql"
	"errors"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

func (s Server) purge(w http.ResponseWriter, r *http.Request, owner string) {
	files, err := s.purgeRecord(r.Context(), owner, r.PathValue("id"))
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "回收站中没有这条记录")
		return
	}
	if err != nil {
		fail(w, http.StatusInternalServerError, "永久删除失败")
		return
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), 5*time.Second)
	defer cancel()
	for _, id := range files {
		var err error
		if s.CloudAttachments != nil {
			err = s.CloudAttachments.remove(ctx, id)
		} else {
			err = os.Remove(filepath.Join(s.AttachmentRoot, id))
		}
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			log.Printf("clean up purged attachment %s: %v", id, err)
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s Server) purgeRecord(ctx context.Context, owner, id string) ([]string, error) {
	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	var kind string
	if err := tx.QueryRowContext(ctx, "SELECT kind FROM records WHERE owner_id=? AND id=? AND deleted_at IS NOT NULL FOR UPDATE", owner, id).Scan(&kind); err != nil {
		return nil, err
	}
	rows, err := tx.QueryContext(ctx, "SELECT id FROM attachments WHERE record_id=?", id)
	if err != nil {
		return nil, err
	}
	var files []string
	for rows.Next() {
		var file string
		if err := rows.Scan(&file); err != nil {
			rows.Close()
			return nil, err
		}
		files = append(files, file)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for sourceKind, fields := range related {
		for field, targetKind := range fields {
			if targetKind != kind {
				continue
			}
			path := "$." + field
			// Give each ID its own pair of separators so adjacent duplicates can also be removed.
			match := "," + id + ","
			_, err := tx.ExecContext(ctx, `UPDATE records SET version=version+1,
				properties=JSON_SET(properties, ?, TRIM(BOTH ',' FROM REPLACE(REPLACE(
					REPLACE(CONCAT(',', JSON_UNQUOTE(JSON_EXTRACT(properties, ?)), ','), ',', ',,'), ?, ''), ',,', ',')))
				WHERE owner_id=? AND kind=? AND FIND_IN_SET(?, JSON_UNQUOTE(JSON_EXTRACT(properties, ?))) > 0`,
				path, path, match, owner, sourceKind, id, path)
			if err != nil {
				return nil, err
			}
		}
	}
	for _, query := range []string{
		"DELETE FROM attachments WHERE record_id=?",
		"DELETE FROM climb_attachments WHERE record_id=?",
		"DELETE FROM records WHERE id=?",
	} {
		if _, err := tx.ExecContext(ctx, query, id); err != nil {
			return nil, err
		}
	}
	return files, tx.Commit()
}
