package workspace

import "testing"

func TestNormalizeGrade(t *testing.T) {
	for _, tc := range []struct{ discipline, input, want string }{
		{"抱石", " v4 ", "V4"},
		{"难度", "5.11A", "5.11a"},
		{"抱石", "5.11a", ""},
		{"难度", "V4", ""},
	} {
		result, ok := normalizeGrade(tc.discipline, tc.input)
		if ok != (tc.want != "") || (ok && result != tc.want) {
			t.Errorf("normalizeGrade(%q, %q) = %q, %v", tc.discipline, tc.input, result, ok)
		}
	}
}
