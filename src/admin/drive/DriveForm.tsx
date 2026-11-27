import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Selector } from "@astryxdesign/core/Selector";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { DriveQRLogin, supportsDriveQRLogin } from "./DriveQRLogin";
import {
  FormState,
  Kind,
  credentialFields,
  driveKindIconPath,
  kindLabel,
  rootDirectoryLabel,
  rootIdPlaceholder,
  usesRootDirectoryID,
} from "./constants";
import { ONEDRIVE_AUTH_MODE_OPENLIST_API } from "./onedriveAuth";

type DriveOption = {
  kind: Kind;
  label: string;
  abbr: string;
};

/** Save-time validation messages keyed by "name" or a credential key. */
export type DriveFormErrors = Record<string, string>;

const DRIVE_OPTIONS: DriveOption[] = [
  { kind: "p115", label: "115 网盘", abbr: "115" },
  { kind: "p123", label: "123网盘", abbr: "123" },
  { kind: "pikpak", label: "PikPak", abbr: "Pk" },
  { kind: "guangyapan", label: "光鸭网盘", abbr: "GY" },
  { kind: "onedrive", label: "OneDrive", abbr: "OD" },
  { kind: "googledrive", label: "Google Drive", abbr: "GD" },
  { kind: "quark", label: "夸克网盘", abbr: "Qk" },
  { kind: "wopan", label: "联通网盘", abbr: "Wo" },
  { kind: "yun139", label: "移动网盘", abbr: "139" },
  { kind: "webdav", label: "WebDAV", abbr: "WD" },
  { kind: "localstorage", label: "本地存储", abbr: "Lo" },
];

export function DriveForm({
  form,
  onChange,
  isEdit,
  onTypeSelected,
  errors = {},
  errorFocusRequest = 0,
}: {
  form: FormState;
  onChange: (f: FormState) => void;
  isEdit: boolean;
  onTypeSelected?: (selected: boolean) => void;
  errors?: DriveFormErrors;
  /** Increments after a failed save so the first invalid field takes focus. */
  errorFocusRequest?: number;
}) {
  const idPrefix = useId();
  const formRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const fields = useMemo(() => credentialFields(form.kind), [form.kind]);
  const [step, setStep] = useState<"type" | "form">(isEdit ? "form" : "type");
  const [changingType, setChangingType] = useState(false);
  const nameId = `${idPrefix}-drive-name`;
  const rootId = `${idPrefix}-drive-root`;
  const visibleFields = fields.filter((field) => {
    const condition = field.visibleWhen;
    if (!condition) return true;
    const controllingField = fields.find(
      (candidate) => candidate.key === condition.key
    );
    const controllingValue =
      form.creds[condition.key] ?? controllingField?.defaultValue ?? "";
    return controllingValue === condition.value;
  });

  useEffect(() => {
    if (isEdit) return;
    if (step === "form") nameInputRef.current?.focus({ preventScroll: true });
    else if (changingType) {
      pickerRef.current?.querySelector<HTMLButtonElement>(`[data-kind="${form.kind}"]`)?.focus();
    }
  }, [step, isEdit, changingType, form.kind]);

  useEffect(() => {
    if (!errorFocusRequest) return;
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [errorFocusRequest]);

  function errorStatus(key: string) {
    const message = errors[key];
    return message ? { type: "error" as const, message } : undefined;
  }

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    onChange({ ...form, [k]: v });
  }
  function setCred(k: string, v: string) {
    const creds = { ...form.creds, [k]: v };
    if (
      form.kind === "onedrive" &&
      k === "auth_mode" &&
      v === ONEDRIVE_AUTH_MODE_OPENLIST_API
    ) {
      creds.client_id = "";
      creds.client_secret = "";
    }
    onChange({ ...form, creds });
  }
  function setKind(v: Kind) {
    onChange({
      ...form,
      kind: v,
      rootId: "",
      creds: {},
    });
  }
  function selectType(kind: Kind) {
    if (kind !== form.kind) setKind(kind);
    setStep("form");
    onTypeSelected?.(true);
  }

  const selectedOption = DRIVE_OPTIONS.find((o) => o.kind === form.kind);
  const selectedIconSrc = selectedOption ? driveKindIconPath(selectedOption.kind) : "";

  if (step === "type" && !isEdit) {
    return (
      <div className="admin-drive-type-picker" ref={pickerRef}>
        <div className="admin-drive-type-grid">
          {DRIVE_OPTIONS.map((opt) => {
            const iconSrc = driveKindIconPath(opt.kind);
            return (
              <button
                key={opt.kind}
                type="button"
                className="admin-drive-type-card"
                data-kind={opt.kind}
                onClick={() => selectType(opt.kind)}
              >
                <span
                  className={`admin-drive-type-card__icon${iconSrc ? " has-image" : ""}`}
                  data-kind={opt.kind}
                >
                  {iconSrc ? (
                    <img
                      src={iconSrc}
                      alt=""
                      aria-hidden="true"
                      className="admin-drive-type-card__icon-img"
                    />
                  ) : (
                    opt.abbr
                  )}
                </span>
                <span className="admin-drive-type-card__label">{opt.label}</span>
                <ChevronRight size={14} className="admin-drive-type-card__arrow" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="admin-form" ref={formRef}>
      {selectedOption && (
        <div className="admin-drive-selected-bar" data-kind={form.kind}>
          <span
            className={`admin-drive-selected-bar__icon${selectedIconSrc ? " has-image" : ""}`}
            data-kind={form.kind}
          >
            {selectedIconSrc ? (
              <img
                src={selectedIconSrc}
                alt=""
                aria-hidden="true"
                className="admin-drive-selected-bar__icon-img"
              />
            ) : (
              selectedOption.abbr
            )}
          </span>
          <div className="admin-drive-selected-bar__text">
            <span className="admin-drive-selected-bar__name">{selectedOption.label}</span>
            <a
              className="admin-drive-docs-link"
              href="https://github.com/nianzhibai/91/blob/main/docs/DRIVE_CREDENTIALS.md"
              target="_blank"
              rel="noopener noreferrer"
            >
              说明文档
            </a>
          </div>
          {!isEdit && (
            <Button
              variant="secondary"
              size="sm"
              className="admin-drive-change-type"
              label="更换"
              onClick={() => {
                setChangingType(true);
                setStep("type");
                onTypeSelected?.(false);
              }}
            />
          )}
        </div>
      )}

      <div className="admin-form__section">
        <div className="admin-form__row">
          <TextInput
            id={nameId}
            ref={nameInputRef}
            label="名称"
            placeholder="为这个网盘设置一个名称"
            value={form.name}
            width="100%"
            status={errorStatus("name")}
            onChange={(next) => set("name", next)}
          />
        </div>
      </div>

      {fields.length > 0 && (
        <div className="admin-form__section">
          {supportsDriveQRLogin(form.kind) && (
            <DriveQRLogin
              key={form.kind}
              kind={form.kind}
              label={kindLabel[form.kind]}
              onCredentials={(credentials) => onChange({ ...form, creds: { ...form.creds, ...credentials } })}
            />
          )}

          {visibleFields.map((f) => (
            <Fragment key={f.key}>
              {f.methodLabel && (
                <div className="admin-form__method-label">{f.methodLabel}</div>
              )}
              <div className="admin-form__row">
                {f.type === "select" ? (
                  <Selector
                    id={`${idPrefix}-credential-${f.key}`}
                    label={f.label}
                    value={form.creds[f.key] ?? f.defaultValue ?? ""}
                    options={(f.options ?? []).map((option) => ({
                      value: option.value,
                      label: option.label,
                    }))}
                    width="100%"
                    status={errorStatus(f.key)}
                    onChange={(next) => setCred(f.key, next)}
                  />
                ) : f.multiline ? (
                  <TextArea
                    id={`${idPrefix}-credential-${f.key}`}
                    label={f.label}
                    placeholder={f.placeholder}
                    hasSpellCheck={false}
                    value={form.creds[f.key] ?? ""}
                    isRequired={f.required && !isEdit}
                    width="100%"
                    status={errorStatus(f.key)}
                    onChange={(next) => setCred(f.key, next)}
                  />
                ) : (
                  <TextInput
                    id={`${idPrefix}-credential-${f.key}`}
                    type="text"
                    label={f.label}
                    placeholder={f.placeholder}
                    value={form.creds[f.key] ?? ""}
                    isRequired={f.required && !isEdit}
                    width="100%"
                    status={errorStatus(f.key)}
                    onChange={(next) => setCred(f.key, next)}
                  />
                )}
              </div>
            </Fragment>
          ))}
        </div>
      )}

      {usesRootDirectoryID(form.kind) && (
        <div className="admin-form__section admin-drive-root-section">
          <div className="admin-form__row">
            <TextInput
              id={rootId}
              label={rootDirectoryLabel(form.kind)}
              placeholder={rootIdPlaceholder(form.kind)}
              value={form.rootId}
              width="100%"
              onChange={(next) => set("rootId", next)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
