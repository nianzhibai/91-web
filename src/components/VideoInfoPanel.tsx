import { useMemo, useState } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { PlusIcon } from "@phosphor-icons/react/dist/csr/Plus";
import { TagIcon } from "@phosphor-icons/react/dist/csr/Tag";
import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { VStack } from "@astryxdesign/core/VStack";
import { DialogCloseButton } from "@/components/DialogCloseButton";
import { useDocumentScrollLock } from "@/lib/useDocumentScrollLock";
import { useNativeBackHandler } from "@/lib/useNativeBack";
import type { TagItem, VideoDetail } from "@/types";
import "@/styles/video-detail-dialogs.css";

type Props = {
  video: VideoDetail;
  availableTags?: TagItem[];
  availableTagsLoading?: boolean;
  availableTagsError?: string;
  onOpenTagEditor?: () => void;
  onRetryAvailableTags?: () => void;
  onCreateTag?: (label: string) => Promise<string>;
  tagSaving?: boolean;
  onTagsChange?: (tags: string[]) => Promise<void>;
};

function normalizeTagLabel(label: string) {
  return label.trim().toLowerCase();
}

function hasTagLabel(labels: readonly string[], target: string) {
  const normalizedTarget = normalizeTagLabel(target);
  return labels.some((label) => normalizeTagLabel(label) === normalizedTarget);
}

function toggleTagLabel(labels: readonly string[], target: string) {
  const normalizedTarget = normalizeTagLabel(target);
  return hasTagLabel(labels, target)
    ? labels.filter((label) => normalizeTagLabel(label) !== normalizedTarget)
    : [...labels, target];
}

/** 视频标签卡，管理员可通过弹窗编辑标签。 */
export function VideoInfoPanel({
  video,
  availableTags = [],
  availableTagsLoading = false,
  availableTagsError = "",
  onOpenTagEditor,
  onRetryAvailableTags,
  onCreateTag,
  tagSaving = false,
  onTagsChange,
}: Props) {
  const [editingTags, setEditingTags] = useState(false);
  const [draftTags, setDraftTags] = useState<string[]>(video.tags ?? []);
  const [tagQuery, setTagQuery] = useState("");
  const [creatingTag, setCreatingTag] = useState(false);
  const [createdInSession, setCreatedInSession] = useState<string[]>([]);
  const [tagError, setTagError] = useState("");
  const busy = tagSaving || creatingTag;

  useDocumentScrollLock(editingTags);
  useNativeBackHandler(editingTags, () => {
    if (!busy) closeTagEditor();
  });

  const tags = video.tags ?? [];

  const sortedAvailable = useMemo(() => {
    const createdRank = new Map(
      createdInSession.map((label, index) => [normalizeTagLabel(label), index])
    );
    return [...availableTags].sort((a, b) => {
      const ar = createdRank.get(normalizeTagLabel(a.label));
      const br = createdRank.get(normalizeTagLabel(b.label));
      if (ar !== undefined || br !== undefined) {
        if (ar === undefined) return 1;
        if (br === undefined) return -1;
        return ar - br;
      }
      const ac = a.count ?? 0;
      const bc = b.count ?? 0;
      if (bc !== ac) return bc - ac;
      return a.label.localeCompare(b.label, "zh-Hans-CN");
    });
  }, [availableTags, createdInSession]);

  const cleanQuery = tagQuery.trim();
  const normalizedQuery = normalizeTagLabel(cleanQuery);
  const exactMatchExists =
    normalizedQuery !== "" &&
    availableTags.some((tag) => normalizeTagLabel(tag.label) === normalizedQuery);
  const canCreateTag =
    Boolean(onCreateTag) &&
    cleanQuery !== "" &&
    !exactMatchExists &&
    !availableTagsLoading;
  const filteredAvailable = useMemo(() => {
    if (!normalizedQuery) return sortedAvailable;
    return sortedAvailable.filter((tag) =>
      tag.label.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery, sortedAvailable]);

  function openTagEditor() {
    setDraftTags(tags);
    setTagQuery("");
    setCreatedInSession([]);
    setTagError("");
    setEditingTags(true);
    onOpenTagEditor?.();
  }

  function closeTagEditor() {
    if (busy) return;
    setEditingTags(false);
    setTagQuery("");
    setCreatedInSession([]);
    setTagError("");
  }

  async function handleCreateTag() {
    if (!onCreateTag || !canCreateTag || busy) return;
    setCreatingTag(true);
    setTagError("");
    try {
      const createdLabel = await onCreateTag(cleanQuery);
      setCreatedInSession((prev) =>
        hasTagLabel(prev, createdLabel) ? prev : [createdLabel, ...prev]
      );
      setDraftTags((prev) =>
        hasTagLabel(prev, createdLabel) ? prev : [...prev, createdLabel]
      );
      setTagQuery("");
    } catch (e) {
      setTagError(e instanceof Error ? e.message : "新建标签失败");
    } finally {
      setCreatingTag(false);
    }
  }

  async function saveTags() {
    if (!onTagsChange || busy) return;
    setTagError("");
    try {
      await onTagsChange(draftTags);
      setEditingTags(false);
      setTagQuery("");
      setCreatedInSession([]);
    } catch (e) {
      setTagError(e instanceof Error ? e.message : "保存标签失败");
    }
  }

  if (tags.length === 0 && !onTagsChange) {
    return null;
  }

  return (
    <section className="vd-info" aria-label="视频信息">
      <div className="vd-info__tags">
        <div className="vd-info__section-head">
          <span className="vd-info__section-title">
            <TagIcon size={14} aria-hidden="true" />
            标签
          </span>
          {onTagsChange && (
            <Button
              variant="ghost"
              size="sm"
              className="vd-info__tags-edit"
              onClick={openTagEditor}
              icon={<PencilSimpleIcon size={14} aria-hidden="true" />}
              label="编辑标签"
            >
              <span>编辑</span>
            </Button>
          )}
        </div>
        {tags.length > 0 && (
          <div className="vd-info__tags-list">
            {tags.map((t) => (
              <Badge key={t} variant="neutral" label={t} />
            ))}
          </div>
        )}
      </div>

      <Dialog
        isOpen={editingTags}
        onOpenChange={(open) => {
          if (!open) closeTagEditor();
        }}
        purpose={busy ? "required" : "form"}
        width={480}
        className="vd-dialog"
      >
        {/* Same dialog layout as the delete confirmation: one inset for
         * header, content and footer. */}
        <Layout
          header={
            <DialogHeader
              title="选择适用的标签"
              endContent={busy ? undefined : <DialogCloseButton icon={<XIcon size={16} />} onClose={closeTagEditor} />}
              endContentEdgeCompensation="all"
              hasDivider={false}
            />
          }
          content={
            <LayoutContent>
              <VStack gap={4}>
                <div className="vd-tag-editor__search">
                  <div className="vd-tag-editor__search-box">
                    <TextInput
                      type="text"
                      size="sm"
                      label={onCreateTag ? "搜索或新建标签" : "搜索标签"}
                      isLabelHidden
                      value={tagQuery}
                      onChange={(next) => {
                        setTagQuery(next);
                        if (tagError) setTagError("");
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && canCreateTag && !busy) {
                          e.preventDefault();
                          void handleCreateTag();
                        }
                      }}
                      placeholder={onCreateTag ? "搜索或新建标签" : "搜索标签"}
                      startIcon={<MagnifyingGlassIcon size={14} aria-hidden="true" />}
                      hasClear={!busy}
                      // Read-only while creating keeps focus for consecutive entries.
                      isReadOnly={creatingTag}
                      isDisabled={tagSaving}
                      width="100%"
                    />
                  </div>
                  {canCreateTag && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="vd-tag-editor__create"
                      icon={<PlusIcon size={14} aria-hidden="true" />}
                      label={creatingTag ? "新建中..." : "新建"}
                      isLoading={creatingTag}
                      isDisabled={busy}
                      onClick={() => void handleCreateTag()}
                    />
                  )}
                </div>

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
                  ) : filteredAvailable.length === 0 ? (
                    <Text type="supporting" color="secondary" className="vd-tag-editor__empty">
                      {cleanQuery
                        ? canCreateTag
                          ? "未找到匹配标签，可新建对应标签"
                          : "未找到匹配标签"
                        : "暂无可用标签"}
                    </Text>
                  ) : (
                    filteredAvailable.map((tag) => {
                      const checked = hasTagLabel(draftTags, tag.label);
                      return (
                        <ToggleButton
                          key={tag.id}
                          className={`tag-chip${checked ? " is-active" : ""}`}
                          size="sm"
                          label={tag.label}
                          isPressed={checked}
                          isDisabled={busy}
                          onPressedChange={() =>
                            setDraftTags((prev) => toggleTagLabel(prev, tag.label))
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
                  isDisabled={busy}
                />
                <Button
                  variant="primary"
                  label={tagSaving ? "保存中..." : "保存"}
                  isLoading={tagSaving}
                  isDisabled={busy || availableTagsLoading || !!availableTagsError}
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
