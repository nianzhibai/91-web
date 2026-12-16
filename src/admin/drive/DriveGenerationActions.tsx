import { Button } from "@astryxdesign/core/Button";
import { useToast } from "@/components/ToastContext";
import * as api from "../api";

const GENERATE_LABEL = "生成资源";

export function DriveGenerationActions({ driveId, onUpdated }: { driveId: string; onUpdated?: () => void }) {
  const { show } = useToast();

  async function generate() {
    try {
      const result = await api.generateDrive(driveId);
      show(result.message, result.state === "started" ? "success" : "info");
      onUpdated?.();
    } catch (error) {
      show(error instanceof Error ? error.message : "触发失败", "error");
    }
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      className="admin-generation-trigger"
      label={GENERATE_LABEL}
      onClick={() => void generate()}
    />
  );
}
