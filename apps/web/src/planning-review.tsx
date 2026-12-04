import type { Entry } from "./activity";
import { usePreferences } from "./preferences";
import { FormattedText, plainText } from "./formatted-text";

export function reviewSections(period?: string) {
  const weekly = !period || period === "周";
  return [
    {key: "body", label: weekly ? "本周总结" : "本期总结"},
    {key: "strengths", label: weekly ? "本周优点" : "本期优点"},
    {key: "improvements", label: weekly ? "本周不足" : "本期不足"},
    {key: "next", label: weekly ? "下周规划" : "下期规划"},
  ] as const;
}

export function ReviewSections({entry}: {entry: Entry}) {
  const {t} = usePreferences();
  return <div className="planning-review-sections">
    {reviewSections(entry.properties.period).map(({key, label}) => {
      const value = key === "body" ? entry.body : entry.properties[key];
      return <section key={key}>
        <h4>{t(label)}</h4>
        {value && plainText(value).trim() ? <p className="record-body"><FormattedText value={value} /></p> : <p className="metadata">{t("未填写")}</p>}
      </section>;
    })}
  </div>;
}
