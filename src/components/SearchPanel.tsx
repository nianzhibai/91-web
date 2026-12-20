import { memo, type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Search, X } from "lucide-react";
import { IconButton } from "@astryxdesign/core/IconButton";
import { withListingNavigation } from "@/lib/listingSearchParams";

type SearchPanelProps = {
  value?: string;
  onSearch?: (keyword: string) => void;
  loading?: boolean;
  navigationPath?: string;
  placeholder?: string;
  className?: string;
  icons?: { search: ReactNode; clear: ReactNode };
};

export const SearchPanel = memo(function SearchPanel({
  value,
  onSearch,
  loading = false,
  navigationPath = "/list",
  placeholder,
  className,
  icons,
}: SearchPanelProps = {}) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const urlKeyword = params.get("q") ?? "";
  const committedKeyword = value ?? urlKeyword;
  const [keyword, setKeyword] = useState(committedKeyword);
  const [submittedKeyword, setSubmittedKeyword] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);
  const hasChanges = keyword.trim() !== committedKeyword.trim();
  const submitUnavailable = loading && !hasChanges;
  const searching = loading && submittedKeyword === committedKeyword.trim();

  function commitSearch(value: string) {
    const q = value.trim();
    if (onSearch) {
      onSearch(q);
      return;
    }
    const next = withListingNavigation(params, {
      q,
      tag: q ? null : undefined,
      page: 1,
    });
    const query = next.toString();
    navigate(query ? `${navigationPath}?${query}` : navigationPath);
  }

  useEffect(() => {
    setKeyword(committedKeyword);
  }, [committedKeyword]);

  useEffect(() => {
    if (!loading && submittedKeyword === committedKeyword.trim()) {
      setSubmittedKeyword(null);
    }
  }, [committedKeyword, loading, submittedKeyword]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (composingRef.current || submitUnavailable) return;
    const q = keyword.trim();
    setKeyword(q);
    setSubmittedKeyword(q);
    inputRef.current?.blur();
    commitSearch(q);
  }

  function handleReset() {
    setKeyword("");
    // With results on screen, clearing the box also leaves the search so the
    // input and the listing never disagree. Otherwise keep typing.
    if (committedKeyword.trim()) {
      inputRef.current?.blur();
      commitSearch("");
      return;
    }
    inputRef.current?.focus();
  }

  const searchInput = (
    <input
      ref={inputRef}
      className="search-panel__input"
      type="text"
      enterKeyHint="search"
      value={keyword}
      onChange={(e) => setKeyword(e.target.value)}
      onCompositionStart={() => { composingRef.current = true; }}
      onCompositionEnd={() => { composingRef.current = false; }}
      onKeyDown={(e) => {
        // Safari may clear isComposing before the IME's confirmation Enter.
        if (e.key === "Enter" && (composingRef.current || e.nativeEvent.isComposing || e.keyCode === 229)) {
          e.preventDefault();
        }
      }}
      placeholder={placeholder}
      aria-label="搜索关键词"
    />
  );

  return (
    <form
      className={`search-panel${className ? ` ${className}` : ""}`}
      onSubmit={handleSubmit}
      role="search"
      data-loading={loading || undefined}
      data-searching={searching || undefined}
    >
      <IconButton
        className="search-panel__submit"
        type="submit"
        variant="ghost"
        size="sm"
        label="搜索"
        aria-disabled={submitUnavailable || undefined}
        icon={icons?.search ?? <Search size={16} aria-hidden="true" />}
      />
      {searchInput}
      <IconButton
        className="search-panel__reset"
        variant="ghost"
        size="sm"
        onClick={handleReset}
        label="清空搜索"
        isDisabled={!keyword}
        icon={icons?.clear ?? <X size={16} aria-hidden="true" />}
      />
      <span className="sr-only" role="status">{loading ? "正在加载搜索结果" : ""}</span>
    </form>
  );
});
