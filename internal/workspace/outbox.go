package workspace

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	"time"

	"github.com/twmb/franz-go/pkg/kgo"
)

const topic = "personal-space.domain-events.v1"

// Relay sends at least once. Consumers deduplicate by event ID.
func Relay(ctx context.Context, db *sql.DB, broker *kgo.Client) {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			for range 50 {
				attempt, cancel := context.WithTimeout(ctx, 5*time.Second)
				published, err := publish(attempt, db, broker)
				cancel()
				if err != nil {
					log.Printf("Kafka outbox relay: %v", err)
				}
				if !published || err != nil {
					break
				}
			}
		}
	}
}

func publish(ctx context.Context, db *sql.DB, broker *kgo.Client) (bool, error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	var event struct {
		ID        uint64 `json:"id"`
		Owner     string `json:"ownerId"`
		Record    string `json:"recordId"`
		Kind      string `json:"kind"`
		Operation string `json:"operation"`
	}
	err = tx.QueryRowContext(ctx, "SELECT id,owner_id,record_id,kind,operation FROM outbox_events WHERE published_at IS NULL ORDER BY id LIMIT 1 FOR UPDATE").
		Scan(&event.ID, &event.Owner, &event.Record, &event.Kind, &event.Operation)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	payload, err := json.Marshal(event)
	if err != nil {
		return false, err
	}
	if err = broker.ProduceSync(ctx, &kgo.Record{Topic: topic, Key: []byte(event.Owner), Value: payload}).FirstErr(); err != nil {
		return false, err
	}
	if _, err = tx.ExecContext(ctx, "UPDATE outbox_events SET published_at=CURRENT_TIMESTAMP(6) WHERE id=?", event.ID); err != nil {
		return false, err
	}
	return true, tx.Commit()
}
