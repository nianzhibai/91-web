import { useMemo, useState } from "react";
import { Pencil, Tag } from "lucide-react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { VStack } from "@astryxdesign/core/VStack";
import { useDocumentScrollLock } from "@/lib/useDocumentScrollLock";
import { useNativeBackHandler } from "@/lib/useNativeBack";
import type { TagItem, VideoDetail } from "@/types";
import "@/styles/video-detail-dialogs.css";

type Props = {
  video: VideoDetail;
  availableTags?: TagItem[];
  availableTagsLoading?: boolean;
  availableTagsError?: string;
  onRetryAvailableTags?: () => void;
  tagSaving?: boolean;
  onTagsChange?: (tags: string[]) => Promise<void>;
};

/** 视频标签卡，管理员可通过弹窗编辑标签。 */
export function VideoInfoPanel({
  video,
  availableTags = [],
  availableTagsLoading = false,
  availableTagsError = "",
  onRetryAvailableTags,
  tagSaving = false,
  onTagsChange,
}: Props) {
  const [editingTags, setEditingTags] = useState(false);
  const [draftTags, setDraftTags] = useState<string[]>(video.tags ?? []);
  const [tagError, setTagError] = useState("");

  useDocumentScrollLock(editingTags);
  useNativeBackHandler(editingTags, () => {
    if (!tagSaving) closeTagEditor();
  });

  const tags = video.tags ?? [];

  const sortedAvailable = useMemo(() => {
    return [...availableTags].sort((a, b) => {
      const ac = a.count ?? 0;
      const bc = b.count ?? 0;
      if (bc !== ac) return bc - ac;
      return a.label.localeCompare(b.label, "zh-Hans-CN");
    });
  }, [availableTags]);

  function openTagEditor() {
    setDraftTags(tags);
    setTagError("");
    setEditingTags(true);
  }

  function closeTagEditor() {
    if (tagSaving) return;
    setEditingTags(false);
    setTagError("");
  }

  async function saveTags() {
    if (!onTagsChange) return;
    setTagError("");
    try {
      await onTagsChange(draftTags);
      setEditingTags(false);
    } catch (e) {
      setTagError(e instanceof Error ? e.message : "保存标签失败");
    }
  }

  return (
    <section className="vd-info" aria-label="视频信息">
      <div className="vd-info__tags">
        <div className="vd-info__section-head">
          <span className="vd-info__section-title">
            <Tag size={15} strokeWidth={2} aria-hidden="true" />
            标签
          </span>
          {onTagsChange && (
            <Button
              variant="ghost"
              size="sm"
              className="vd-info__tags-edit"
              onClick={openTagEditor}
              icon={<Pencil size={13} aria-hidden="true" />}
              label="编辑标签"
            >
              <span>编辑</span>
            </Button>
          )}
        </div>
        <div className="vd-info__tags-list">
          {tags.length === 0 ? (
            <Text type="supporting" color="secondary" className="vd-info__tags-empty">
              暂无标签
            </Text>
          ) : (
            tags.map((t) => (
              <Badge key={t} variant="neutral" label={t} />
            ))
          )}
        </div>
      </div>

      <Dialog
        isOpen={editingTags}
        onOpenChange={(open) => {
          if (!open) closeTagEditor();
        }}
        purpose={tagSaving ? "required" : "form"}
        width={480}
        className="vd-dialog"
      >
        {/* Same dialog layout as the delete confirmation: one inset for
         * header, content and footer. */}
        <Layout
          header={
            <DialogHeader
              title="选择适用的标签"
              onOpenChange={tagSaving ? undefined : (open) => { if (!open) closeTagEditor(); }}
              hasDivider={false}
            />
          }
          content={
            <LayoutContent>
              <VStack gap={4}>
                <div className="vd-tag-editor__grid">
                  {availableTagsLoading ? (
                    <HStack gap={2} align="center" justify="center" className="vd-tag-editor__empty" role="status">
                      <Spinner size="sm" aria-hidden="true" />
                      <Text type="supporting" color="secondary">正在加载标签…</Text>
                    </HStack>
                  ) : availableTagsError ? (
                    <Banner
                      status="error"
                      title={availableTagsError}
                      endContent={
                        onRetryAvailableTags ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            label="重新加载"
                            onClick={onRetryAvailableTags}
                          />
                        ) : undefined
                      }
                    />
                  ) : sortedAvailable.length === 0 ? (
                    <Text type="supporting" color="secondary" className="vd-tag-editor__empty">
                      暂无可用标签
                    </Text>
                  ) : (
                    sortedAvailable.map((tag) => {
                      const checked = draftTags.includes(tag.label);
                      return (
                        <ToggleButton
                          key={tag.id}
                          size="sm"
                          label={tag.label}
                          isPressed={checked}
                          isDisabled={tagSaving}
                          onPressedChange={() =>
                            setDraftTags((prev) =>
                              prev.includes(tag.label)
                                ? prev.filter((t) => t !== tag.label)
                                : [...prev, tag.label]
                            )
                          }
                        />
                      );
                    })
                  )}
                </div>

                {tagError && <Banner status="error" title={tagError} />}
              </VStack>
            </LayoutContent>
          }
          footer={
            <LayoutFooter>
              <HStack gap={2} justify="end">
                <Button
                  variant="secondary"
                  label="取消"
                  onClick={closeTagEditor}
                  isDisabled={tagSaving}
                />
                <Button
                  variant="primary"
                  label={tagSaving ? "保存中..." : "保存"}
                  isLoading={tagSaving}
                  isDisabled={tagSaving || availableTagsLoading || !!availableTagsError}
                  onClick={saveTags}
                />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>
    </section>
  );
}
