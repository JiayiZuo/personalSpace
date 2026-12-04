import { Popconfirm } from "antd";
import type { ReactElement } from "react";
import { usePreferences } from "./preferences";

export function ConfirmDelete({title, description, onConfirm, children}: {
  title: string;
  description?: string;
  onConfirm: () => void | Promise<void>;
  children: ReactElement;
}) {
  const {t} = usePreferences();
  return <Popconfirm title={t(title)} description={description} onConfirm={onConfirm}
    okText={t("确认")} cancelText={t("取消")} okButtonProps={{danger: true}}>
    {children}
  </Popconfirm>;
}
