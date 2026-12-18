export type Field = { key: string; label: string; options?: string[]; type?: string };
const field = (key: string, label: string, options?: string[]): Field => ({ key, label, options });
const date = (key: string, label: string): Field => ({ key, label, type: "date" });
const number = (key: string, label: string): Field => ({ key, label, type: "number" });
const yesNo = ["否", "是"];
const state = ["待开始", "进行中", "已完成", "暂停"];

export const catalog: Record<string, { label: string; fields: Field[] }> = {
  year_plan: {label: "全年总览", fields: [
    field("planType", "类型", ["日期明细", "法定假期", "休假方案"]),
    date("until", "结束日期"), {key: "highlight", label: "高亮颜色", type: "color"},
  ]},
  goal: { label: "目标", fields: [field("period", "周期", ["年度", "季度", "月度", "周", "日"]), field("status", "状态", state), number("progress", "进度（%）"), field("parent", "上级目标")] },
  task: { label: "任务", fields: [field("status", "状态", state), field("priority", "优先级", ["一般", "重要", "紧急"]), number("minutes", "预计分钟数"), field("goal", "关联目标"), number("deferred", "顺延次数")] },
  event: { label: "日程", fields: [field("allDay", "全天", yesNo), field("start", "开始"), field("end", "结束"), field("repeat", "重复", ["不重复", "每日", "每周", "每月"]), field("shared", "允许订阅", yesNo), field("goal", "关联目标"), field("task", "来源任务")] },
  habit: { label: "习惯", fields: [field("frequency", "频率", ["每日", "每周"]), number("target", "目标次数"), number("done", "完成次数")] },
  review: { label: "复盘", fields: [field("period", "周期", ["年度", "季度", "月度", "周", "日"])] },
  climb_plan: { label: "训练计划", fields: [field("focus", "专项", ["攀爬", "指力", "拉力", "核心", "灵活性", "恢复"]), number("minutes", "计划分钟数")] },
  climb_wishlist: { label: "心愿单与素材库", fields: [
    field("category", "资料类型", ["岩场", "线路", "其他"]),
    field("status", "状态", ["待研究", "想去", "已去"]),
    field("crag", "岩场"), field("location", "地点"), field("sector", "区域或岩壁"),
    field("discipline", "项目", ["抱石", "难度"]), field("grade", "等级"),
    field("season", "适合季节"), field("access", "到达方式"), field("url", "参考链接"),
  ] },
  climb_session: { label: "训练日志", fields: [field("venue", "岩馆或地点"), field("discipline", "项目", ["抱石", "难度"]), number("minutes", "实际分钟数"), number("rpe", "主观强度（RPE）"), number("routesTried", "尝试线路数"), number("routesSent", "完攀线路数"), field("focus", "训练重点", ["技术", "极限攀爬", "容量训练", "力量耐力", "指力", "力量", "灵活性", "恢复", "混合"]), number("sleepHours", "前一晚睡眠（小时）"), number("fatigue", "训练前疲劳（0–10）"), number("pain", "训练中疼痛（0–10）"), field("weakness", "主要限制因素", ["技术", "指力", "力量", "力量耐力", "灵活性", "心理", "恢复", "其他"]), field("condition", "身体反馈"), field("goal", "目标"), field("event", "来源日程"), field("task", "来源任务")] },
  climb_analysis: {label: "训练分析", fields: []},
  climb_route: { label: "线路", fields: [field("session", "训练日志"), field("venue", "岩馆或地点"), field("discipline", "项目", ["抱石", "难度"]), field("grade", "等级（V4 / 5.11a）"), field("result", "结果", ["首攀", "完攀", "未完成"]), field("openProject", "加入待攻克", yesNo)] },
  climb_attempt: { label: "线路尝试", fields: [field("route", "线路"), field("session", "训练日志"), field("discipline", "项目", ["抱石", "难度"]), field("grade", "等级（V4 / 5.11a）"), number("tries", "尝试次数"), field("result", "结果", ["首攀", "完攀", "未完成"]), field("openProject", "加入待攻克", yesNo)] },
  skill: { label: "技能", fields: [field("status", "阶段", ["未开始", "学习中", "练习中", "已掌握", "待复习"]), field("parent", "前置技能"), field("evidence", "掌握标准")] },
  project: { label: "学习项目", fields: [field("status", "状态", state), field("output", "预期产出"), date("deadline", "截止日")] },
  resource: { label: "学习资料", fields: [field("category", "品类"), field("type", "资料类型", ["书", "课程", "文章", "视频"]), field("url", "链接"), field("status", "状态", state)] },
  note: { label: "笔记", fields: [field("category", "品类"), field("project", "相关项目")] },
  study: { label: "学习记录", fields: [number("minutes", "学习分钟数"), field("project", "相关项目"), field("next", "下一步"), field("goal", "目标"), field("event", "来源日程"), field("task", "来源任务")] },
  card: { label: "复习卡", fields: [field("category", "品类"), field("cardType", "卡片类型", ["普通复习卡", "单词卡"]), field("answer", "答案"), date("due", "下次复习日期")] },
  inspiration: { label: "灵感", fields: [field("source", "来源"), field("journals", "关联日记")] },
  journal: { label: "日记", fields: [field("mood", "心情", ["开心", "平静", "疲惫", "低落"]), field("place", "地点"), field("goal", "目标"), field("session", "训练日志"), field("study", "学习记录"), field("inspirations", "关联灵感")] },
  garment: { label: "衣橱单品", fields: [field("category", "品类"), field("color", "颜色"), field("season", "季节"), number("price", "价格（元）"), field("status", "状态", ["在用", "待清洗", "收纳", "闲置", "淘汰"])] },
  look: { label: "穿搭组合", fields: [field("items", "单品"), field("occasion", "场景"), field("makeup", "关联妆容")] },
  wear: { label: "穿着记录", fields: [field("look", "穿搭"), field("occasion", "场景"), number("rating", "评分")] },
  beauty_product: { label: "美妆产品", fields: [field("category", "品类", ["护肤", "底妆", "唇妆", "眼妆", "其他"]), field("shade", "色号"), date("opened", "开封日"), date("expires", "到期日")] },
  makeup_look: { label: "妆容", fields: [field("items", "使用产品"), field("occasion", "场景")] },
  beauty_use: { label: "美妆使用", fields: [field("product", "产品或妆容"), number("rating", "评分")] },
};

export const groups = [
  { id: "today", label: "今日", icon: "◷", kinds: [] },
  { id: "planning", label: "规划与日程", icon: "▦", kinds: ["goal", "event", "task", "review", "habit", "year_plan"] },
  { id: "climbing", label: "攀岩", icon: "△", kinds: ["climb_session", "climb_plan", "climb_attempt", "climb_wishlist", "climb_analysis"] },
  { id: "learning", label: "学习", icon: "◇", kinds: ["project", "skill", "resource", "note", "study", "card"] },
  { id: "journal", label: "灵感日记", icon: "✧", kinds: ["inspiration", "journal"] },
  { id: "wardrobe", label: "穿搭与美妆", icon: "♧", kinds: ["garment", "look", "wear", "beauty_product", "makeup_look", "beauty_use"] },
  { id: "reports", label: "数据复盘", icon: "▤", kinds: [] },
  { id: "people", label: "用户搜索", icon: "◎", kinds: [] },
  { id: "profile", label: "个人资料", icon: "◉", kinds: [] },
  { id: "settings", label: "设置", icon: "⚙", kinds: [] },
];
