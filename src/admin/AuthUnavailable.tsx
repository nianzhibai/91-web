import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import "@/styles/admin-controls.css";
import "@/styles/login.css";
import { useAuth } from "./AuthContext";

export function AuthUnavailable() {
  const { refresh } = useAuth();
  const [retrying, setRetrying] = useState(false);

  async function retry() {
    if (retrying) return;
    setRetrying(true);
    try {
      await refresh();
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div className="admin-loading-screen">
      <div className="auth-unavailable" role="alert">
        <Banner
          status="error"
          title="暂时无法确认登录状态，请稍后重试。"
          endContent={
            <Button
              variant="primary"
              size="sm"
              isLoading={retrying}
              isDisabled={retrying}
              label={retrying ? "重试中..." : "重试"}
              onClick={retry}
            />
          }
        />
      </div>
    </div>
  );
}
