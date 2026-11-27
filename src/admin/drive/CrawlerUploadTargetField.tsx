import { useId } from "react";
import { Selector } from "@astryxdesign/core/Selector";
import { kindLabel } from "./constants";
import * as api from "../api";

export function CrawlerUploadTargetField({
  value,
  onChange,
  uploadTargets,
  disabled = false,
}: {
  value: string;
  onChange: (v: string) => void;
  uploadTargets: api.AdminDrive[];
  disabled?: boolean;
}) {
  const targetId = useId();
  const options = [
    { value: "", label: "本地保存，不上传" },
    ...uploadTargets.map((d) => ({
      value: d.id,
      label: `${kindLabel[d.kind] ?? d.kind} · ${d.name || d.id}`,
    })),
  ];

  return (
    <div className="admin-form__row">
      <Selector
        id={targetId}
        label="视频上传目标"
        value={value}
        isDisabled={disabled}
        options={options}
        width="100%"
        onChange={onChange}
      />
    </div>
  );
}
