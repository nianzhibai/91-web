import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Spinner } from "@astryxdesign/core/Spinner";
import { TextInput } from "@astryxdesign/core/TextInput";
import "@/styles/admin-controls.css";
import "@/styles/login.css";
import { MIN_PASSWORD_LENGTH, NEW_PASSWORD_PLACEHOLDER, validatePassword } from "@/lib/passwordRules";
import { useAuth } from "./AuthContext";
import { AuthUnavailable } from "./AuthUnavailable";
import * as api from "./api";
import { PasswordInput } from "./PasswordInput";
import brandIconUrl from "@/assets/brand-icon.png";

// Backend auth errors are short English codes (`admin_auth.go`); show them in
// the UI language and fall back to the raw message for anything unrecognised.
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  "invalid credentials": "用户名或密码错误",
  "ip banned": "当前 IP 已被禁止登录",
  "user banned": "该账号已被封禁",
  "setup required": "请先创建管理员账号",
  "setup already completed": "管理员账号已创建，请直接登录",
  "username is required": "请输入用户名",
  "password must be at least 8 characters": `密码至少 ${MIN_PASSWORD_LENGTH} 位`,
  "password is too long": "密码过长",
};

function authErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error) || !error.message) return fallback;
  return AUTH_ERROR_MESSAGES[error.message] ?? error.message;
}

type FieldName = "username" | "password" | "confirm";

const FIELD_IDS: Record<FieldName, string> = {
  username: "admin-login-username",
  password: "admin-login-password",
  confirm: "admin-login-password-confirm",
};

function getFieldErrors({
  u,
  p,
  p2,
  isSetup,
  submitted,
}: {
  u: string;
  p: string;
  p2: string;
  isSetup: boolean;
  submitted: boolean;
}): Record<FieldName, string> {
  const required = (value: string, message: string) => (submitted && !value ? message : "");
  return {
    username: required(u.trim(), "请输入用户名"),
    password: required(p, "请输入密码") || (isSetup && submitted ? validatePassword(p) : ""),
    confirm: isSetup
      ? required(p2, "请再次输入密码") || (p2 && p !== p2 ? "两次输入的密码不一致" : "")
      : "",
  };
}

function errorStatus(message: string) {
  return message ? { type: "error" as const, message } : undefined;
}

export function LoginPage() {
  const { status, login, refresh } = useAuth();
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [p2, setP2] = useState("");
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Field errors stay hidden until the first submit so the form does not
  // complain while the user is still typing; a mismatch shows as soon as the
  // confirmation has content.
  const [submitted, setSubmitted] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const isSetup = setupRequired === true;
  const fieldErrors = getFieldErrors({ u, p, p2, isSetup, submitted });

  useEffect(() => {
    let active = true;
    api.setupStatus()
      .then((res) => {
        if (active) setSetupRequired(res.required);
      })
      .catch((e) => {
        if (active) {
          setSetupRequired(false);
          setErr(e instanceof Error ? e.message : "初始化状态检查失败");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (status === "loading" || setupRequired === null) {
    return (
      <div className="admin-loading-screen">
        <Spinner size="md" label="检查登录状态..." />
      </div>
    );
  }

  if (status === "unavailable") {
    return <AuthUnavailable />;
  }

  // 已登录：回到来源页，或默认去首页
  if (status === "authed") {
    const from = (location.state as { from?: string } | null)?.from ?? "/";
    return <Navigate to={from} replace />;
  }

  // A server error describes the previous attempt; drop it once the user edits.
  function editField(setter: (value: string) => void) {
    return (value: string) => {
      setter(value);
      setErr(null);
    };
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setErr(null);
    setSubmitted(true);

    const errors = getFieldErrors({ u, p, p2, isSetup, submitted: true });
    const firstInvalid = (Object.keys(errors) as FieldName[]).find((name) => errors[name]);
    if (firstInvalid) {
      document.getElementById(FIELD_IDS[firstInvalid])?.focus();
      return;
    }

    setLoading(true);
    try {
      if (isSetup) {
        await api.setupAdmin(u, p);
        await refresh();
        setSetupRequired(false);
        navigate("/admin", { replace: true });
        return;
      } else {
        const role = await login(u, p);
        if (role === "admin") {
          const from = (location.state as { from?: string } | null)?.from ?? "/admin";
          navigate(from, { replace: true });
        } else {
          navigate("/", { replace: true });
        }
        return;
      }
    } catch (e) {
      setErr(authErrorMessage(e, isSetup ? "创建管理员账号失败" : "登录失败"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <main className="auth-panel">
        <header className="auth-panel__head">
          <img className="auth-panel__logo" src={brandIconUrl} alt="91" />
          {isSetup && <h1 className="auth-panel__title">欢迎使用 91</h1>}
        </header>

        <form
          className="auth-panel__form"
          onSubmit={handleSubmit}
          aria-label={isSetup ? "创建管理员账号" : "登录"}
        >
          {err && <Banner status="error" title={err} />}

          <TextInput
            id={FIELD_IDS.username}
            label="用户名"
            value={u}
            onChange={editField(setU)}
            hasAutoFocus
            autoComplete="username"
            isDisabled={loading}
            status={errorStatus(fieldErrors.username)}
            statusVariant="detached"
            width="100%"
          />

          <PasswordInput
            id={FIELD_IDS.password}
            label="密码"
            value={p}
            onChange={editField(setP)}
            placeholder={isSetup ? NEW_PASSWORD_PLACEHOLDER : undefined}
            autoComplete={isSetup ? "new-password" : "current-password"}
            isDisabled={loading}
            status={errorStatus(fieldErrors.password)}
          />

          {isSetup && (
            <PasswordInput
              id={FIELD_IDS.confirm}
              label="确认密码"
              value={p2}
              onChange={editField(setP2)}
              autoComplete="new-password"
              isDisabled={loading}
              status={errorStatus(fieldErrors.confirm)}
            />
          )}

          <Button
            variant="primary"
            type="submit"
            width="100%"
            isLoading={loading}
            label={
              loading
                ? isSetup
                  ? "创建中..."
                  : "登录中..."
                : isSetup
                  ? "创建管理员并进入后台"
                  : "登录"
            }
          />
        </form>
      </main>
    </div>
  );
}
