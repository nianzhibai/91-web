import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import "@/styles/admin-controls.css";
import "@/styles/login.css";
import { useAuth } from "./AuthContext";
import { AuthUnavailable } from "./AuthUnavailable";
import { useToast } from "@/components/ToastContext";
import * as api from "./api";
import { PasswordInput } from "./PasswordInput";
import brandIconUrl from "@/assets/brand-icon.png";

export function LoginPage() {
  const { status, login, refresh } = useAuth();
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [p2, setP2] = useState("");
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { show } = useToast();
  const passwordMismatch = setupRequired === true && p2.length > 0 && p !== p2;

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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (setupRequired && p !== p2) {
      setErr("两次输入的密码不一致");
      return;
    }
    setLoading(true);
    try {
      if (setupRequired) {
        await api.setupAdmin(u, p);
        await refresh();
        setSetupRequired(false);
        show("管理员账号已设置", "success");
        navigate("/admin", { replace: true });
        return;
      } else {
        const role = await login(u, p);
        show("登录成功", "success");
        if (role === "admin") {
          const from = (location.state as { from?: string } | null)?.from ?? "/admin";
          navigate(from, { replace: true });
        } else {
          navigate("/", { replace: true });
        }
        return;
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-login">
      <Card className="admin-login__card" padding={6} elevation="low">
        <form onSubmit={handleSubmit}>
          <VStack gap={5}>
            <header className="admin-login__head">
              <img className="admin-login__logo" src={brandIconUrl} alt="" />
              <Heading level={1} className="admin-login__title">
                {setupRequired ? "创建管理员账号" : "欢迎回来"}
              </Heading>
              {setupRequired && (
                <Text as="p" type="supporting" color="secondary" className="admin-login__subtitle">
                  首次使用，请设置用于管理站点的账号
                </Text>
              )}
            </header>
            <div className="admin-form">
              <TextInput
                label="用户名"
                value={u}
                onChange={setU}
                hasAutoFocus
                autoComplete="username"
                width="100%"
              />
              <div className="admin-form__row">
                <PasswordInput
                  id="admin-login-password"
                  label="密码"
                  value={p}
                  onChange={setP}
                  autoComplete={setupRequired ? "new-password" : "current-password"}
                />
              </div>
              {setupRequired && (
                <div className="admin-form__row">
                  <PasswordInput
                    id="admin-login-password-confirm"
                    label="确认密码"
                    value={p2}
                    onChange={setP2}
                    autoComplete="new-password"
                    status={passwordMismatch ? { type: "error", message: "密码不一致" } : undefined}
                  />
                </div>
              )}
              <Button
                variant="primary"
                type="submit"
                width="100%"
                isLoading={loading}
                isDisabled={loading || !u || !p || (setupRequired && (!p2 || passwordMismatch))}
                label={
                  loading
                    ? setupRequired
                      ? "保存中..."
                      : "登录中..."
                    : setupRequired
                      ? "保存并进入"
                      : "登录"
                }
              />
              {err && <Banner status="error" title={err} />}
            </div>
          </VStack>
        </form>
      </Card>
    </div>
  );
}
