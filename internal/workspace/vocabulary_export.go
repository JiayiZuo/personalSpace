package workspace

import (
	"archive/zip"
	"bytes"
	"database/sql"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"strings"
	"unicode"
)

const docxMIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

func (s Server) exportVocabulary(w http.ResponseWriter, r *http.Request, owner string) {
	var title, body string
	var raw []byte
	err := s.DB.QueryRowContext(r.Context(), `SELECT title, body, properties FROM records
		WHERE owner_id=? AND id=? AND kind='card' AND deleted_at IS NULL`, owner, r.PathValue("id")).Scan(&title, &body, &raw)
	if errors.Is(err, sql.ErrNoRows) {
		http.NotFound(w, r)
		return
	}
	var properties map[string]string
	if err != nil || json.Unmarshal(raw, &properties) != nil {
		fail(w, http.StatusInternalServerError, "导出 Word 失败")
		return
	}
	if properties["cardType"] != "单词卡" {
		http.NotFound(w, r)
		return
	}
	content, err := vocabularyDOCX(title, body, properties["cardTemplate"] == "vocabulary")
	if err != nil {
		fail(w, http.StatusInternalServerError, "导出 Word 失败")
		return
	}
	name := strings.Trim(strings.Map(func(ch rune) rune {
		if unicode.IsControl(ch) || strings.ContainsRune(`<>:"/\|?*`, ch) {
			return '_'
		}
		return ch
	}, title), " .")
	if name == "" {
		name = "vocabulary"
	}
	w.Header().Set("Content-Type", docxMIME)
	w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": name + ".docx"}))
	_, _ = w.Write(content)
}

func vocabularyDOCX(title, body string, table bool) ([]byte, error) {
	const declaration = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
	const wordNS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
	const relNS = "http://schemas.openxmlformats.org/package/2006/relationships"
	const officeRel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/"

	var document strings.Builder
	document.WriteString(declaration + `<w:document xmlns:w="` + wordNS + `"><w:body>`)
	writeVocabularyParagraph(&document, title, `<w:pStyle w:val="Title"/>`, "")
	lines := strings.Split(strings.ReplaceAll(vocabularyPlainText(body), "\r\n", "\n"), "\n")
	if table {
		document.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders>`)
		for _, edge := range []string{"top", "left", "bottom", "right", "insideH", "insideV"} {
			fmt.Fprintf(&document, `<w:%s w:val="single" w:sz="4" w:color="D9D9D9"/>`, edge)
		}
		document.WriteString(`</w:tblBorders><w:tblLayout w:type="fixed"/>
			<w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar>
			</w:tblPr><w:tblGrid><w:gridCol w:w="2600"/><w:gridCol w:w="2460"/><w:gridCol w:w="4300"/></w:tblGrid>`)
		writeVocabularyRow(&document, [3]string{"日语", "罗马音", "意思"}, true)
		for _, line := range lines {
			parts := strings.Split(line, "\t")
			if strings.TrimSpace(line) == "" {
				continue
			}
			var cells [3]string
			copy(cells[:], parts)
			if len(parts) > 3 {
				cells[2] = strings.Join(parts[2:], " ")
			}
			writeVocabularyRow(&document, cells, false)
		}
		document.WriteString("</w:tbl>")
	} else {
		for _, line := range lines {
			writeVocabularyParagraph(&document, line, "", "")
		}
	}
	document.WriteString(`<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`)

	var result bytes.Buffer
	archive := zip.NewWriter(&result)
	for _, part := range [][2]string{
		{"[Content_Types].xml", declaration + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
			<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
			<Default Extension="xml" ContentType="application/xml"/>
			<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
			<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`},
		{"_rels/.rels", declaration + `<Relationships xmlns="` + relNS + `"><Relationship Id="rId1" Type="` + officeRel + `officeDocument" Target="word/document.xml"/></Relationships>`},
		{"word/_rels/document.xml.rels", declaration + `<Relationships xmlns="` + relNS + `"><Relationship Id="rId1" Type="` + officeRel + `styles" Target="styles.xml"/></Relationships>`},
		{"word/styles.xml", declaration + `<w:styles xmlns:w="` + wordNS + `">
			<w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>
			<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:pPr><w:keepNext/><w:spacing w:after="240"/></w:pPr>
			<w:rPr><w:b/><w:color w:val="000000"/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style></w:styles>`},
		{"word/document.xml", document.String()},
	} {
		file, err := archive.Create(part[0])
		if err != nil {
			return nil, err
		}
		if _, err := io.WriteString(file, part[1]); err != nil {
			return nil, err
		}
	}
	if err := archive.Close(); err != nil {
		return nil, err
	}
	return result.Bytes(), nil
}

func vocabularyPlainText(body string) string {
	encoded, ok := strings.CutPrefix(body, "@personal-space:text:1@")
	if !ok {
		return body
	}
	var runs []struct {
		Text *string `json:"text"`
	}
	if json.Unmarshal([]byte(encoded), &runs) != nil || len(runs) == 0 {
		return body
	}
	var text strings.Builder
	for _, run := range runs {
		if run.Text == nil {
			return body
		}
		text.WriteString(*run.Text)
	}
	return text.String()
}

func writeVocabularyRow(document *strings.Builder, cells [3]string, header bool) {
	document.WriteString("<w:tr>")
	shading, emphasis := "", ""
	if header {
		document.WriteString("<w:trPr><w:tblHeader/></w:trPr>")
		shading, emphasis = `<w:shd w:fill="EAF3FF"/>`, "<w:b/>"
	}
	for i, width := range []int{2600, 2460, 4300} {
		fmt.Fprintf(document, `<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/>%s<w:vAlign w:val="center"/></w:tcPr>`, width, shading)
		writeVocabularyParagraph(document, cells[i], "", emphasis)
		document.WriteString("</w:tc>")
	}
	document.WriteString("</w:tr>")
}

func writeVocabularyParagraph(document *strings.Builder, text, style, emphasis string) {
	document.WriteString(`<w:p><w:pPr>` + style + `</w:pPr><w:r><w:rPr>` + emphasis + `</w:rPr><w:t xml:space="preserve">`)
	_ = xml.EscapeText(document, []byte(text))
	document.WriteString("</w:t></w:r></w:p>")
}
