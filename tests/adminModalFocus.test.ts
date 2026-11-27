import "./helpers/dom-environment.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement, useState } from "react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Modal } from "../src/admin/Modal.tsx";

const modalSource = readFileSync(
  new URL("../src/admin/Modal.tsx", import.meta.url),
  "utf8"
);

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

test("admin modal names the native dialog element for titled and titleless modals", () => {
  try {
    const titled = render(
      createElement(
        Modal,
        { open: true, title: "编辑标签", onClose: () => {} },
        createElement("p", null, "内容")
      )
    );
    const titledDialog = titled.getByRole("dialog", { name: "编辑标签" });
    assert.equal(titledDialog.tagName, "DIALOG");
    const labelledBy = titledDialog.getAttribute("aria-labelledby");
    assert.ok(labelledBy);
    assert.equal(document.getElementById(labelledBy)?.textContent, "编辑标签");
    assert.equal(titledDialog.querySelector(".admin-modal")?.getAttribute("aria-labelledby"), null);
    titled.unmount();

    const titleless = render(
      createElement(
        Modal,
        { open: true, ariaLabel: "选择网盘类型", onClose: () => {} },
        createElement("p", null, "内容")
      )
    );
    const titlelessDialog = titleless.getByRole("dialog", { name: "选择网盘类型" });
    assert.equal(titlelessDialog.tagName, "DIALOG");
    assert.equal(titlelessDialog.getAttribute("aria-label"), "选择网盘类型");
    assert.equal(titlelessDialog.querySelector(".admin-modal")?.getAttribute("aria-label"), null);
    assert.ok(titlelessDialog.querySelector(".admin-modal__header.is-titleless"));
  } finally {
    cleanup();
  }
});

test("admin modal uses Astryx Dialog with form purpose so backdrop clicks do not close dialogs", () => {
  assert.match(modalSource, /import \{ Dialog, DialogHeader \} from "@astryxdesign\/core\/Dialog";/);
  assert.match(modalSource, /<Dialog[\s\S]*?purpose="form"/);
  assert.doesNotMatch(modalSource, /onMouseDown=\{\(e\) =>/);
  assert.doesNotMatch(modalSource, /e\.target === e\.currentTarget/);

  let closed = 0;
  try {
    const view = render(
      createElement(
        Modal,
        { open: true, title: "编辑", onClose: () => { closed += 1; } },
        createElement("input", { "aria-label": "名称" })
      )
    );
    const dialog = view.getByRole("dialog", { name: "编辑" });
    fireEvent.click(dialog);
    assert.equal(closed, 0);
  } finally {
    cleanup();
  }
});

test("admin modal preserves inner focus when close handler identity changes", () => {
  assert.match(modalSource, /const onCloseRef = useRef\(onClose\);/);
  assert.match(modalSource, /onCloseRef\.current = onClose;/);

  try {
    const view = render(
      createElement(
        Modal,
        { open: true, title: "重命名", onClose: () => {} },
        createElement("input", { "aria-label": "新名称" })
      )
    );
    const input = view.getByRole("textbox", { name: "新名称" });
    input.focus();
    assert.equal(document.activeElement, input);

    view.rerender(
      createElement(
        Modal,
        { open: true, title: "重命名", onClose: () => {} },
        createElement("input", { "aria-label": "新名称" })
      )
    );
    assert.equal(document.activeElement, input);
  } finally {
    cleanup();
  }
});

test("admin modal restores focus by default and skips restoring focus when restoreFocus is false", async () => {
  function Harness({ restoreFocus }: { restoreFocus: boolean }) {
    const [open, setOpen] = useState(false);
    return createElement(
      "div",
      null,
      createElement(
        "button",
        { type: "button", onClick: () => setOpen(true) },
        "打开弹窗"
      ),
      createElement(
        Modal,
        {
          open,
          title: "确认操作",
          restoreFocus,
          onClose: () => setOpen(false),
        },
        createElement(
          "button",
          { type: "button", onClick: () => setOpen(false) },
          "完成"
        )
      )
    );
  }

  try {
    const withRestore = render(createElement(Harness, { restoreFocus: true }));
    const openerA = withRestore.getByRole("button", { name: "打开弹窗" });
    openerA.focus();
    fireEvent.click(openerA);
    const finishA = withRestore.getByRole("button", { name: "完成" });
    finishA.focus();
    fireEvent.click(finishA);
    await flushMicrotasks();
    assert.equal(document.activeElement, openerA);
    withRestore.unmount();

    const withoutRestore = render(createElement(Harness, { restoreFocus: false }));
    const openerB = withoutRestore.getByRole("button", { name: "打开弹窗" });
    openerB.focus();
    fireEvent.click(openerB);
    const finishB = withoutRestore.getByRole("button", { name: "完成" });
    finishB.focus();
    fireEvent.click(finishB);
    await flushMicrotasks();
    assert.notEqual(document.activeElement, openerB);
  } finally {
    cleanup();
  }
});
