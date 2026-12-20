import { useState } from "react";
import {
  Ban,
  Key,
  Plus,
  ShieldOff,
  Trash2,
} from "lucide-react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import * as api from "./api";
import { useToast } from "@/components/ToastContext";
import { NEW_PASSWORD_PLACEHOLDER, validatePassword } from "@/lib/passwordRules";
import { Modal } from "./Modal";
import { ConfirmModal } from "./ConfirmModal";
import { PasswordInput } from "./PasswordInput";
import { useAdminFloatingActionSpace } from "./useAdminFloatingActionSpace";
import { useAdminRouteActive } from "./AdminRouteCache";
import { useAdminResource } from "./useAdminResource";
import { ResourceErrorBanners } from "./ResourceErrorBanners";

type Tab = "users" | "ips";

export function UsersPage() {
  const floatingActionPageRef = useAdminFloatingActionSpace<HTMLDivElement>();
  const [tab, setTab] = useState<Tab>("users");
  const routeActive = useAdminRouteActive();
  const userResource = useAdminResource(api.listUsers, {
    queryKey: "users", active: routeActive, intervalMs: null, initialData: [],
  });
  const ipResource = useAdminResource(api.listBannedIPs, {
    queryKey: "banned-ips", active: routeActive, intervalMs: null, initialData: [],
  });
  const { data: users, invalidate: refreshUsers } = userResource;
  const { data: ips, invalidate: refreshIPs } = ipResource;
  const resource = tab === "users" ? userResource : ipResource;
  const loading = resource.loading;
  const [showCreate, setShowCreate] = useState(false);
  const [createUsername, setCreateUsername] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createRole, setCreateRole] = useState("user");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [resetPasswordId, setResetPasswordId] = useState<number | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<api.AdminUser | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [unbanIPConfirm, setUnbanIPConfirm] = useState<string | null>(null);
  const [unbanningIP, setUnbanningIP] = useState(false);
  const [unbanIPError, setUnbanIPError] = useState("");
  const [banConfirm, setBanConfirm] = useState<api.AdminUser | null>(null);
  const [banPendingId, setBanPendingId] = useState<number | null>(null);
  const [banError, setBanError] = useState("");
  const { show } = useToast();
  const createPasswordError = validatePassword(createPassword);
  const resetPasswordError = validatePassword(resetPasswordValue);

  async function handleCreate() {
    if (!createUsername.trim() || !createPassword || createPasswordError) return;
    setCreating(true);
    setCreateError("");
    try {
      await api.createUser({
        username: createUsername.trim(),
        password: createPassword,
        role: createRole,
      });
      setShowCreate(false);
      setCreateUsername("");
      setCreatePassword("");
      setCreateRole("user");
      await refreshUsers();
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : "创建用户失败");
    } finally {
      setCreating(false);
    }
  }

  function closeCreate() {
    if (creating) return;
    setShowCreate(false);
    setCreateError("");
  }

  // Banning is disruptive, so it asks first and reports failure in that dialog;
  // lifting a ban is immediate, so its failure can only go to a toast.
  async function setUserBanned(user: api.AdminUser, banned: boolean) {
    if (banPendingId !== null) return;
    setBanPendingId(user.id);
    setBanError("");
    try {
      if (banned) {
        await api.banUser(user.id);
        setBanConfirm(null);
      } else {
        await api.unbanUser(user.id);
      }
      await refreshUsers();
    } catch (e) {
      const message = e instanceof Error ? e.message : "操作失败";
      if (banned) setBanError(message);
      else show(message, "error");
    } finally {
      setBanPendingId(null);
    }
  }

  async function handleDelete() {
    if (!deleteConfirm) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await api.deleteUser(deleteConfirm.id);
      setDeleteConfirm(null);
      await refreshUsers();
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  }

  async function handleResetPassword() {
    if (!resetPasswordId || !resetPasswordValue || resetPasswordError) return;
    setResetting(true);
    setResetError("");
    try {
      await api.resetPassword(resetPasswordId, resetPasswordValue);
      show("密码已重置", "success");
      setResetPasswordId(null);
      setResetPasswordValue("");
    } catch (e) {
      setResetError(e instanceof Error ? e.message : "重置密码失败");
    } finally {
      setResetting(false);
    }
  }

  function closeResetPassword() {
    if (resetting) return;
    setResetPasswordId(null);
    setResetPasswordValue("");
    setResetError("");
  }

  async function handleUnbanIP() {
    if (!unbanIPConfirm || unbanningIP) return;
    setUnbanningIP(true);
    setUnbanIPError("");
    try {
      await api.unbanIP(unbanIPConfirm);
      setUnbanIPConfirm(null);
      await refreshIPs();
    } catch (e) {
      setUnbanIPError(e instanceof Error ? e.message : "解封失败");
    } finally {
      setUnbanningIP(false);
    }
  }

  function formatTime(ts: number) {
    return new Date(ts).toLocaleString("zh-CN");
  }

  return (
    <div
      ref={floatingActionPageRef}
      className="admin-page admin-page--with-floating-actions"
      aria-busy={loading || undefined}
    >
      <div className="admin-users-toolbar">
        <div className="admin-users-tabs">
          <SegmentedControl
            label="用户分组"
            size="md"
            value={tab}
            onChange={(next) => setTab(next as Tab)}
          >
            <SegmentedControlItem value="users" label="用户列表" />
            <SegmentedControlItem value="ips" label="封禁IP" />
          </SegmentedControl>
        </div>
      </div>

      {tab === "users" && (
        <Button
          data-admin-floating-actions
          variant="primary"
          elevation="med"
          className="admin-create-fab"
          icon={<Plus size={16} aria-hidden="true" />}
          label="新建用户"
          onClick={() => setShowCreate(true)}
        />
      )}

      <ResourceErrorBanners failures={[{ error: resource.error, retry: resource.refresh }]} />
      {!loading && tab === "users" && resource.ready && (
        <div className="admin-table-wrap admin-users-table-wrap">
          <table className="admin-table admin-users-table">
            <thead>
              <tr>
                <th>用户名</th>
                <th>角色</th>
                <th>状态</th>
                <th>创建时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr className="admin-empty-row">
                  <td className="admin-empty-cell" colSpan={5}>暂无用户</td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td className="admin-users-table__username" data-label="用户名">
                      <span className="admin-users-table__username-value">{u.username}</span>
                    </td>
                    <td className="admin-users-table__role" data-label="角色">
                      <Badge
                        variant={u.role === "admin" ? "info" : "neutral"}
                        label={u.role === "admin" ? "管理员" : "普通用户"}
                      />
                    </td>
                    <td className="admin-users-table__state" data-label="状态">
                      {u.banned ? (
                        <Badge variant="error" label="已封禁" />
                      ) : (
                        <Badge variant="success" label="正常" />
                      )}
                    </td>
                    <td className="admin-users-table__time" data-label="创建时间">
                      {formatTime(u.createdAt)}
                    </td>
                    <td className="admin-users-table__actions is-actions" data-label="操作">
                      <div className="admin-users-table__action-row">
                        <IconButton
                          variant="secondary"
                          size="sm"
                          onClick={() => u.banned ? void setUserBanned(u, false) : setBanConfirm(u)}
                          isDisabled={banPendingId === u.id}
                          isLoading={banPendingId === u.id}
                          label={u.banned ? "解封" : "封禁"}
                          tooltip={u.banned ? "解封" : "封禁"}
                          icon={u.banned ? <ShieldOff size={14} aria-hidden="true" /> : <Ban size={14} aria-hidden="true" />}
                        />
                        <IconButton
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setResetPasswordId(u.id);
                            setResetPasswordValue("");
                          }}
                          label="重置密码"
                          tooltip="重置密码"
                          icon={<Key size={14} aria-hidden="true" />}
                        />
                        <IconButton
                          variant="destructive"
                          size="sm"
                          onClick={() => setDeleteConfirm(u)}
                          label="删除"
                          tooltip="删除"
                          icon={<Trash2 size={14} aria-hidden="true" />}
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {!loading && tab === "ips" && resource.ready && (
        <div className="admin-table-wrap admin-users-table-wrap">
          <table className="admin-table admin-banned-ips-table">
            <thead>
              <tr>
                <th>IP 地址</th>
                <th>原因</th>
                <th>封禁时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {ips.length === 0 ? (
                <tr className="admin-empty-row">
                  <td className="admin-empty-cell" colSpan={4}>暂无封禁IP</td>
                </tr>
              ) : (
                ips.map((ip) => (
                  <tr key={ip.ip}>
                    <td className="admin-banned-ips-table__ip" data-label="IP 地址">
                      <code>{ip.ip}</code>
                    </td>
                    <td className="admin-banned-ips-table__reason" data-label="原因">
                      {ip.reason || "-"}
                    </td>
                    <td className="admin-banned-ips-table__time" data-label="封禁时间">
                      {formatTime(ip.createdAt)}
                    </td>
                    <td className="admin-banned-ips-table__actions is-actions" data-label="操作">
                      <Button
                        variant="secondary"
                        size="sm"
                        label="解除封禁"
                        onClick={() => setUnbanIPConfirm(ip.ip)}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Create User Modal */}
      <Modal
        open={showCreate}
        title="创建用户"
        size="xs"
        className="admin-modal--user-create"
        onClose={closeCreate}
        error={createError}
        footer={
          <>
            <Button variant="secondary" label="取消" isDisabled={creating} onClick={closeCreate} />
            <Button
              variant="primary"
              label={creating ? "创建中..." : "创建"}
              isLoading={creating}
              isDisabled={creating || !createUsername.trim() || !createPassword || Boolean(createPasswordError)}
              onClick={handleCreate}
            />
          </>
        }
      >
        <div className="admin-form">
          <TextInput
            label="用户名"
            htmlName="admin-create-username"
            autoComplete="off"
            value={createUsername}
            onChange={(value) => {
              setCreateUsername(value);
              setCreateError("");
            }}
            hasAutoFocus
            width="100%"
          />
          <div className="admin-form__row">
            <PasswordInput
              id="admin-create-password"
              name="admin-create-password"
              label="密码"
              autoComplete="new-password"
              placeholder={NEW_PASSWORD_PLACEHOLDER}
              value={createPassword}
              onChange={(value) => {
                setCreatePassword(value);
                setCreateError("");
              }}
              status={createPasswordError ? { type: "error", message: createPasswordError } : undefined}
            />
          </div>
          <div className="admin-form__row">
            <Selector
              label="角色"
              value={createRole}
              options={[
                { value: "user", label: "普通用户" },
                { value: "admin", label: "管理员" },
              ]}
              width="100%"
              onChange={(value) => {
                setCreateRole(value);
                setCreateError("");
              }}
            />
          </div>
        </div>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={resetPasswordId !== null}
        title="重置密码"
        size="xs"
        className="admin-modal--password-reset"
        onClose={closeResetPassword}
        error={resetError}
        footer={
          <>
            <Button variant="secondary" label="取消" isDisabled={resetting} onClick={closeResetPassword} />
            <Button
              variant="primary"
              label={resetting ? "重置中..." : "重置"}
              isLoading={resetting}
              isDisabled={resetting || !resetPasswordValue || Boolean(resetPasswordError)}
              onClick={handleResetPassword}
            />
          </>
        }
      >
        <div className="admin-form">
          <div className="admin-form__row">
            <PasswordInput
              id="admin-reset-password"
              name="admin-reset-password"
              label="新密码"
              autoComplete="new-password"
              placeholder={NEW_PASSWORD_PLACEHOLDER}
              value={resetPasswordValue}
              onChange={(value) => {
                setResetPasswordValue(value);
                setResetError("");
              }}
              hasAutoFocus
              status={resetPasswordError ? { type: "error", message: resetPasswordError } : undefined}
            />
          </div>
        </div>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmModal
        open={deleteConfirm !== null}
        title="删除用户"
        message={`确定要删除用户「${deleteConfirm?.username ?? ""}」吗？`}
        hideIcon
        danger
        modalClassName="admin-modal--user-delete"
        size="xs"
        onConfirm={handleDelete}
        onCancel={() => {
          setDeleteConfirm(null);
          setDeleteError("");
        }}
        loading={deleting}
        error={deleteError}
      />

      {/* Unban IP Confirm */}
      <ConfirmModal
        open={unbanIPConfirm !== null}
        title="解除IP封禁"
        message={`确定要解除 IP「${unbanIPConfirm ?? ""}」的封禁吗？`}
        hideIcon
        modalClassName="admin-modal--ip-unban"
        size="xs"
        onConfirm={handleUnbanIP}
        onCancel={() => {
          setUnbanIPConfirm(null);
          setUnbanIPError("");
        }}
        loading={unbanningIP}
        error={unbanIPError}
      />

      <ConfirmModal
        open={banConfirm !== null}
        title="封禁用户"
        message={`确定要封禁用户「${banConfirm?.username ?? ""}」吗？`}
        hideIcon
        danger
        modalClassName="admin-modal--user-delete"
        size="xs"
        onConfirm={() => { if (banConfirm) void setUserBanned(banConfirm, true); }}
        onCancel={() => {
          setBanConfirm(null);
          setBanError("");
        }}
        loading={banConfirm !== null && banPendingId === banConfirm.id}
        error={banError}
      />
    </div>
  );
}
