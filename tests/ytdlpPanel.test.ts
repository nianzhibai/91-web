import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { MemoryRouter } from "react-router";
import { act, fireEvent, render, within } from "./helpers/dom";
import { ToastProvider } from "../src/components/ToastContext";

Object.defineProperty(globalThis, "Window", { configurable: true, value: window.Window });
window.scrollTo = () => {};
window.Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
window.Range.prototype.getBoundingClientRect = () => new window.DOMRect();

const { YTDLPPanel, formatJSRuntime } = await import("../src/admin/telegram/YTDLPPanel");
const { SettingsPage } = await import("../src/admin/SettingsPage");
const { TelegramPage } = await import("../src/admin/TelegramPage");
const { TelegramStatusProvider } = await import("../src/admin/telegram/TelegramStatusProvider");
const { resetTelegramAvailability } = await import("../src/admin/telegram/availability");

function ytdlpStatus(overrides: Record<string, unknown> = {}) {
  return {
    available: true,
    binaryPath: "/usr/local/bin/yt-dlp",
    config: {
      binaryPath: "",
      concurrency: 1,
      cookiesDir: "",
      enabled: true,
      format: "",
      impersonate: "",
      jsRuntimePath: "",
      maxDurationSeconds: 14400,
      maxFileSizeBytes: 4 * 1024 ** 3,
      maxHeight: 1080,
      maxPlaylistItems: 10,
      timeoutSeconds: 1800,
      useSourceThumbnail: true,
    },
    cookies: [],
    cookiesDir: "/data/ytdlp/cookies",
    enabled: true,
    jsRuntime: "deno",
    jsRuntimePath: "/usr/local/bin/deno",
    jsRuntimeVersion: "2.3.0",
    version: "2026.05.01",
    ...overrides,
  };
}

async function mountYTDLPPanel() {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(createElement(ToastProvider, null, createElement(YTDLPPanel)));
  });
  return view;
}

async function mountTelegramPage() {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(createElement(MemoryRouter, null, createElement(ToastProvider, null,
      createElement(TelegramStatusProvider, { workspaceActive: true }, createElement(TelegramPage)),
    )));
  });
  return view;
}

async function openTelegramSettings() {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/admin/settings?section=telegram"] },
        createElement(ToastProvider, null, createElement(SettingsPage)),
      ),
    );
  });
  return view;
}

test("YTDLPPanel renders unavailable status neutrally when disabled and as error when enabled", async (t) => {
  let enabled = false;
  t.mock.method(globalThis, "fetch", async (input: string) => {
    if (String(input).endsWith("/ytdlp/status")) {
      return Response.json(
        ytdlpStatus({
          enabled,
          available: false,
          version: "",
          binaryPath: "",
          jsRuntime: "",
          jsRuntimeVersion: "",
          error: "yt-dlp not found",
        }),
      );
    }
    throw new Error(`Unexpected fetch: ${input}`);
  });

  const disabledView = await mountYTDLPPanel();
  assert.ok(disabledView.container.textContent?.includes("未启用"));
  const disabledStatus = disabledView.container.querySelector(".tg-status");
  assert.equal(disabledStatus?.classList.contains("is-error"), false);
  assert.equal(disabledStatus?.textContent, "yt-dlp 不可用");
  assert.equal(disabledView.queryByText("yt-dlp not found"), null);
  disabledView.unmount();

  enabled = true;
  const enabledView = await mountYTDLPPanel();
  const enabledStatus = enabledView.container.querySelector(".tg-status");
  assert.equal(enabledStatus?.classList.contains("is-error"), true);
  assert.equal(enabledStatus?.textContent, "yt-dlp 不可用");
  assert.equal(enabledView.queryByText("yt-dlp not found"), null);
  assert.ok(enabledView.getByRole("button", { name: "重新检测" }));
});

test("Telegram keeps connection faults separate from status read failures and retries only the failed request", async (t) => {
  t.after(resetTelegramAvailability);
  let statusReads = 0;
  let ytReads = 0;
  const error = "api.getYTDLPStatus is not a function";
  t.mock.method(globalThis, "fetch", async (path: string) => {
    switch (path) {
      case "/admin/api/telegram/availability":
        return Response.json({ enabled: true });
      case "/admin/api/telegram/status":
        statusReads++;
        return Response.json({ enabled: true, connection: { enabled: true, state: "error", username: "example_bot", error: "connect: timeout" } });
      case "/admin/api/ytdlp/status":
        if (++ytReads === 1) return Response.json({ error }, { status: 400 });
        return Response.json(ytdlpStatus());
      case "/admin/api/config.yaml":
        return new Response("telegram: { enabled: true }", { headers: { ETag: '"v1"' } });
      default:
        if (path === "/admin/api/drives" || path.startsWith("/admin/api/import-jobs?")) return Response.json([]);
        throw new Error(`Unexpected fetch: ${path}`);
    }
  });
  const view = await mountTelegramPage();
  // Status read failures stay inside their card instead of page-level banners.
  assert.equal(view.container.querySelector(".telegram-page > .tg-actions"), null);
  const bot = within(view.getByRole("region", { name: "连接状态" }));
  assert.equal(bot.getByText("连接异常").closest(".tg-status")?.textContent, "连接异常");
  assert.ok(bot.getByRole("button", { name: "测试连接" }));
  assert.equal(bot.queryByText("connect: timeout"), null);

  const yt = within(view.getByRole("region", { name: "外链解析" }));
  assert.equal(yt.getByRole("alert").textContent, "状态读取失败");
  assert.equal(yt.queryByText("yt-dlp 不可用"), null);
  assert.equal(yt.queryByText(error), null);
  assert.equal(yt.queryByRole("button", { name: "检查更新" }), null);
  await act(async () => { fireEvent.click(yt.getByRole("button", { name: "重试" })); });
  assert.ok(yt.getByText("yt-dlp 可用"));
  assert.ok(yt.getByRole("button", { name: "检查更新" }));
  assert.equal(yt.queryByRole("alert"), null);
  assert.equal(statusReads, 1);
  assert.equal(ytReads, 2);
});

test("YTDLPPanel keeps previous metrics with a single error title after a failed refresh", async (t) => {
  let failed = false;
  t.mock.method(globalThis, "fetch", async () => failed
    ? Response.json({ error: "status unavailable" }, { status: 400 })
    : Response.json(ytdlpStatus()));
  const view = await mountYTDLPPanel();
  assert.ok(view.getByText("yt-dlp 可用"));
  failed = true;
  await act(async () => { window.dispatchEvent(new window.Event("focus")); });
  assert.equal(view.getByRole("alert").textContent, "状态刷新失败");
  assert.ok(view.getByText("/usr/local/bin/yt-dlp"));
  assert.equal(view.queryByText("yt-dlp 可用"), null);
  assert.equal(view.queryByText("status unavailable"), null);
});

test("YTDLPPanel explains a missing backend endpoint in the same status area", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: "Not Found" }, { status: 404 }));
  const view = await mountYTDLPPanel();
  assert.equal(view.getByRole("alert").textContent, "后端不支持外链解析");
  assert.equal(view.queryByText("yt-dlp 不可用"), null);
});

test("YTDLPPanel confirms up-to-date inline and updates when a newer version is available", async (t) => {
  let currentVersion = "2026.05.01";
  let hasUpdate = false;
  let updateCalls = 0;

  t.mock.method(globalThis, "fetch", async (input: string, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/ytdlp/status")) {
      return Response.json(ytdlpStatus({ version: currentVersion }));
    }
    if (url.endsWith("/ytdlp/update/check")) {
      return Response.json({
        assetName: "yt-dlp_linux",
        canUpdate: true,
        checkedAt: "2026-06-01T00:00:00Z",
        currentVersion,
        hasUpdate,
        latestVersion: "2026.06.01",
        releaseUrl: "https://example.com/release",
      });
    }
    if (url.endsWith("/ytdlp/update") && init?.method === "POST") {
      updateCalls += 1;
      currentVersion = "2026.06.01";
      return Response.json({
        binaryPath: "/usr/local/bin/yt-dlp",
        currentVersion,
        previousVersion: "2026.05.01",
        updated: true,
      });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  });

  const view = await mountYTDLPPanel();
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "检查更新" }));
  });
  assert.ok(view.getByRole("button", { name: "已是最新" }));

  hasUpdate = true;
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "已是最新" }));
  });
  const updateButton = view.getByRole("button", { name: "更新到 2026.06.01" });
  await act(async () => {
    fireEvent.click(updateButton);
  });
  assert.equal(updateCalls, 1);
  assert.ok(view.getByRole("button", { name: "检查更新" }));
  assert.ok(view.container.textContent?.includes("2026.06.01"));
});

test("YTDLPPanel clears a stale update button once status already matches the target version", async (t) => {
  let version = "2026.05.01";
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const url = String(input);
    if (url.endsWith("/ytdlp/status")) {
      return Response.json(ytdlpStatus({ version }));
    }
    if (url.endsWith("/ytdlp/update/check")) {
      return Response.json({
        assetName: "yt-dlp_linux",
        canUpdate: true,
        checkedAt: "2026-06-01T00:00:00Z",
        currentVersion: version,
        hasUpdate: true,
        latestVersion: "2026.06.01",
        releaseUrl: "https://example.com/release",
      });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  });

  const view = await mountYTDLPPanel();
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "检查更新" }));
  });
  assert.ok(view.getByRole("button", { name: "更新到 2026.06.01" }));

  // Simulate an external update picked up on window focus refresh.
  version = "2026.06.01";
  await act(async () => {
    window.dispatchEvent(new window.Event("focus"));
  });
  assert.ok(view.getByRole("button", { name: "检查更新" }));
});

test("YTDLPPanel cookies dialog supports saving immediately and deleting without a warning icon", async (t) => {
  let cookies: Array<{ domain: string; sizeBytes: number; updatedAt: string }> = [];
  let savedPayload: { domain: string; content: string } | null = null;
  let deletedDomain = "";

  t.mock.method(globalThis, "fetch", async (input: string, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/ytdlp/status")) {
      return Response.json(ytdlpStatus({ cookies }));
    }
    if (url.includes("/ytdlp/cookies/") && init?.method === "PUT") {
      const domain = decodeURIComponent(url.split("/ytdlp/cookies/")[1]);
      const body = JSON.parse(String(init.body)) as { content: string };
      savedPayload = { domain, content: body.content };
      const entry = {
        domain,
        sizeBytes: body.content.length,
        updatedAt: "2026-06-01T00:00:00Z",
      };
      cookies = [...cookies.filter((item) => item.domain !== domain), entry];
      return Response.json(entry);
    }
    if (url.includes("/ytdlp/cookies/") && init?.method === "DELETE") {
      deletedDomain = decodeURIComponent(url.split("/ytdlp/cookies/")[1]);
      cookies = cookies.filter((item) => item.domain !== deletedDomain);
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  });

  const view = await mountYTDLPPanel();
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "添加" }));
  });

  // Empty list opens straight into the add form.
  const domainInput = document.querySelector<HTMLInputElement>('input[placeholder="youtube.com"]');
  const contentInput = document.querySelector<HTMLTextAreaElement>('textarea[placeholder="粘贴 cookies.txt"]');
  const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
  assert.ok(domainInput);
  assert.ok(contentInput);
  assert.ok(fileInput);

  const cookieFile = new window.File(["# Netscape HTTP Cookie File\n"], "youtube.txt", {
    type: "text/plain",
  });
  Object.defineProperty(cookieFile, "text", {
    value: async () => "# Netscape HTTP Cookie File\n",
  });
  await act(async () => {
    fireEvent.change(domainInput, { target: { value: " youtube.com " } });
    fireEvent.change(fileInput, { target: { files: [cookieFile] } });
  });
  assert.equal(contentInput.value, "# Netscape HTTP Cookie File\n");
  await act(async () => {
    fireEvent.click(within(document.body).getByRole("button", { name: "保存" }));
  });

  assert.deepEqual(savedPayload, {
    domain: "youtube.com",
    content: "# Netscape HTTP Cookie File\n",
  });
  assert.ok(document.body.textContent?.includes("youtube.com"));
  assert.ok(view.getByRole("button", { name: "1 个站点" }));

  // Delete confirmation dialog omits the warning icon.
  await act(async () => {
    fireEvent.click(within(document.body).getByRole("button", { name: "删除 youtube.com" }));
  });
  const confirmModal = document.querySelector(".admin-modal--confirm");
  assert.ok(confirmModal);
  assert.equal(confirmModal.querySelector(".admin-confirm__icon"), null);

  await act(async () => {
    fireEvent.click(within(confirmModal as HTMLElement).getByRole("button", { name: "删除" }));
  });
  assert.equal(deletedDomain, "youtube.com");
  assert.ok(view.getByRole("button", { name: "添加" }));
});

test("yt-dlp settings accept decimal limits and block invalid or fractional entries until fixed or reset", async (t) => {
  const initialYAML =
    "telegram:\n  enabled: true\nytdlp:\n  enabled: true\n  max_file_size_bytes: 4294967296\n  max_duration: 14400\n  max_playlist_items: 10\n";
  let configRequests = 0;

  t.mock.method(globalThis, "fetch", async (input: string) => {
    if (String(input).endsWith("config.yaml")) {
      configRequests += 1;
      return new Response(initialYAML, { headers: { ETag: '"v1"' } });
    }
    throw new Error(`Unexpected fetch: ${input}`);
  });

  const view = await openTelegramSettings();
  const ytdlpSection = view.container.querySelector('[aria-labelledby="tg-ytdlp-title"]') as HTMLElement;
  assert.ok(ytdlpSection);
  const fileSizeInput = within(ytdlpSection).getByLabelText("文件上限（GiB）") as HTMLInputElement;
  const durationInput = within(ytdlpSection).getByLabelText("时长上限（分钟）") as HTMLInputElement;
  const playlistInput = within(ytdlpSection).getByLabelText("合集展开上限") as HTMLInputElement;
  const saveButton = () => view.getByRole("button", { name: "预览并保存配置" });
  const resetButton = () => view.getByRole("button", { name: "还原更改" });
  const statusText = () =>
    view.container.querySelector(".admin-config-actions__status")?.textContent;

  // Typing a decimal intermediate ("1.") stays editable and commits 1.5 cleanly.
  await act(async () => {
    fireEvent.focus(fileSizeInput);
    fireEvent.change(fileSizeInput, { target: { value: "1." } });
  });
  assert.equal(fileSizeInput.value, "1.");

  await act(async () => {
    fireEvent.change(fileSizeInput, { target: { value: "1.5" } });
    fireEvent.blur(fileSizeInput);
    fireEvent.focus(durationInput);
    fireEvent.change(durationInput, { target: { value: "1.5" } });
    fireEvent.blur(durationInput);
  });
  assert.equal(fileSizeInput.value, "1.5");
  assert.equal(durationInput.value, "1.5");
  assert.equal(statusText(), "有未保存更改");

  // Previewing the diff confirms rounded bytes and seconds are written to YAML.
  await act(async () => {
    fireEvent.click(saveButton());
  });
  assert.ok(document.body.textContent?.includes(`max_file_size_bytes: ${Math.round(1.5 * 1024 ** 3)}`));
  assert.ok(document.body.textContent?.includes("max_duration: 90"));
  await act(async () => {
    fireEvent.click(within(document.body).getByRole("button", { name: "返回修改" }));
  });

  // Fractional playlist limit is rejected in Chinese and blocks save until reset.
  const requestsBeforeInvalid = configRequests;
  await act(async () => {
    fireEvent.focus(playlistInput);
    fireEvent.change(playlistInput, { target: { value: "1.5" } });
    fireEvent.keyDown(playlistInput, { key: "Enter" });
    fireEvent.submit(view.container.querySelector("#config-visual-form")!);
  });
  assert.ok(ytdlpSection.textContent?.includes("请输入正整数"));
  assert.equal(statusText(), "配置有误");
  assert.equal(saveButton().getAttribute("aria-disabled"), "true");
  assert.equal(configRequests, requestsBeforeInvalid);

  // Reset restores all values and clears the validation error.
  await act(async () => {
    fireEvent.click(resetButton());
  });
  const resetFileSizeInput = within(ytdlpSection).getByLabelText("文件上限（GiB）") as HTMLInputElement;
  const resetPlaylistInput = within(ytdlpSection).getByLabelText("合集展开上限") as HTMLInputElement;
  assert.equal(resetFileSizeInput.value, "4");
  assert.equal(resetPlaylistInput.value, "10");
  assert.equal(statusText(), "已同步");

  // Non-numeric text in a decimal limit field also blocks saving cleanly without writing NaN/null.
  await act(async () => {
    fireEvent.focus(resetFileSizeInput);
    fireEvent.change(resetFileSizeInput, { target: { value: "abc" } });
    fireEvent.blur(resetFileSizeInput);
  });
  assert.ok(ytdlpSection.textContent?.includes("请输入有效数字"));
  assert.equal(statusText(), "配置有误");
  assert.equal(saveButton().getAttribute("aria-disabled"), "true");
  assert.equal(resetButton().getAttribute("aria-disabled"), null);
});

test("yt-dlp limit fields clamp out-of-range entries to the backend bounds", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: string) => {
    if (String(input).endsWith("config.yaml")) {
      return new Response("telegram:\n  enabled: true\nytdlp:\n  enabled: true\n", { headers: { ETag: '"v1"' } });
    }
    throw new Error(`Unexpected fetch: ${input}`);
  });

  const view = await openTelegramSettings();
  const ytdlpSection = view.container.querySelector('[aria-labelledby="tg-ytdlp-title"]') as HTMLElement;
  const field = (label: string) => within(ytdlpSection).getByLabelText(label) as HTMLInputElement;
  async function enter(label: string, value: string) {
    const input = field(label);
    await act(async () => {
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value } });
      fireEvent.blur(input);
    });
  }

  await enter("时长上限（分钟）", "0.5");
  assert.equal(field("时长上限（分钟）").value, "1");
  await enter("时长上限（分钟）", "2000");
  assert.equal(field("时长上限（分钟）").value, "1440");
  await enter("文件上限（GiB）", "20");
  assert.equal(field("文件上限（GiB）").value, "16");
  await enter("合集展开上限", "80");
  assert.equal(field("合集展开上限").value, "50");
  assert.equal(ytdlpSection.textContent?.includes("请输入"), false);

  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "预览并保存配置" }));
  });
  const diff = document.body.textContent ?? "";
  assert.ok(diff.includes("max_duration: 86400"));
  assert.ok(diff.includes(`max_file_size_bytes: ${16 * 1024 ** 3}`));
  assert.ok(diff.includes("max_playlist_items: 50"));
});

test("YTDLPPanel deduplicates verbose JS runtime versions and drops build triples", async (t) => {
  assert.equal(
    formatJSRuntime("deno", "deno 2.9.9 (stable, release, x86_64-unknown-linux-gnu)"),
    "deno 2.9.9",
  );
  assert.equal(formatJSRuntime("deno", "2.3.0"), "deno 2.3.0");
  assert.equal(formatJSRuntime("deno", "deno"), "deno");
  assert.equal(formatJSRuntime("node", "v22.14.0"), "node v22.14.0");
  assert.equal(formatJSRuntime("quickjs", "QuickJS version 2025-04-26"), "quickjs 2025-04-26");
  assert.equal(
    formatJSRuntime("deno", "deno 2.9.9 (stable, release, x86_64-unknown-linux-gnu)\nv8 14.5"),
    "deno 2.9.9",
  );
  assert.equal(formatJSRuntime("deno", ""), "deno");
  assert.equal(formatJSRuntime("", "2.9.9"), "—");

  t.mock.method(globalThis, "fetch", async (input: string) => {
    if (String(input).endsWith("/ytdlp/status")) {
      return Response.json(
        ytdlpStatus({
          jsRuntime: "deno",
          jsRuntimePath: "/usr/local/bin/deno",
          jsRuntimeVersion: "deno 2.9.9 (stable, release, x86_64-unknown-linux-gnu)",
        }),
      );
    }
    throw new Error(`Unexpected fetch: ${input}`);
  });

  const view = await mountYTDLPPanel();
  const runtimeLabel = view.getByText("JS 运行时");
  const runtimeValue = runtimeLabel.parentElement?.querySelector("dd");
  assert.equal(runtimeValue?.textContent, "deno 2.9.9");
  assert.equal(runtimeValue?.getAttribute("title"), "/usr/local/bin/deno");
});

test("telegram metrics grid constrains rows so long yt-dlp values ellipsize inside the panel", () => {
  const telegramCss = readFileSync(new URL("../src/styles/telegram.css", import.meta.url), "utf8");
  const ruleBody = (selector: string) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = Array.from(
      telegramCss.matchAll(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, "g")),
    );
    assert.ok(matches.length > 0, `Expected CSS rule for ${selector}`);
    return matches.map((match) => match[1]).join("\n");
  };

  assert.match(ruleBody(".tg-overview"), /grid-template-columns\s*:\s*minmax\(0,\s*1fr\)/);
  assert.match(ruleBody(".tg-overview"), /min-width\s*:\s*0/);
  assert.match(ruleBody(".tg-connection-metrics"), /grid-template-columns\s*:\s*minmax\(0,\s*1fr\)/);
  assert.match(ruleBody(".tg-connection-metrics > div"), /min-width\s*:\s*0/);
  assert.match(ruleBody(".tg-connection-metrics dt"), /white-space\s*:\s*nowrap/);
  assert.match(ruleBody(".tg-connection-metrics dd"), /min-width\s*:\s*0/);
  assert.match(
    telegramCss,
    /\.admin-page\.telegram-page\s*\{[^}]*display\s*:\s*grid;[^}]*grid-template-columns\s*:\s*minmax\(0,\s*1fr\)/s,
  );
});
