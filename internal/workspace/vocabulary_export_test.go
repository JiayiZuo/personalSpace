package workspace

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"io"
	"strings"
	"testing"
)

func TestVocabularyDOCX(t *testing.T) {
	content, err := vocabularyDOCX("日语 & 复习", "山\tyama\t山\n\t\t\n猫\tneko\t猫", true)
	if err != nil {
		t.Fatal(err)
	}
	archive, err := zip.NewReader(bytes.NewReader(content), int64(len(content)))
	if err != nil {
		t.Fatal(err)
	}
	parts := map[string]string{}
	for _, part := range archive.File {
		reader, err := part.Open()
		if err != nil {
			t.Fatal(err)
		}
		body, err := io.ReadAll(reader)
		reader.Close()
		if err != nil {
			t.Fatal(err)
		}
		decoder := xml.NewDecoder(bytes.NewReader(body))
		for {
			if _, err := decoder.Token(); err == io.EOF {
				break
			} else if err != nil {
				t.Fatalf("%s: %v", part.Name, err)
			}
		}
		parts[part.Name] = string(body)
	}
	for _, name := range []string{"[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml", "word/_rels/document.xml.rels"} {
		if parts[name] == "" {
			t.Errorf("missing DOCX part %s", name)
		}
	}
	document := parts["word/document.xml"]
	for _, expected := range []string{"日语 &amp; 复习", "罗马音", "意思", "yama", "neko", "<w:tblHeader/>"} {
		if !strings.Contains(document, expected) {
			t.Errorf("missing %q", expected)
		}
	}
	if strings.Count(document, "<w:tr>") != 3 || strings.Count(document, "<w:tc>") != 9 {
		t.Error("expected three columns, two data rows and one repeating header")
	}
}
