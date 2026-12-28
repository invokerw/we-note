import {
  CloudDownloadOutlined,
  DisconnectOutlined,
  EllipsisOutlined,
  LinkOutlined,
  RobotOutlined,
} from "@ant-design/icons";
import { Alert, Button, Dropdown, Modal, Tag, type ModalProps } from "antd";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useChoicePopup } from "../Choice";
import "./connections.css";

type DialogProps = Omit<ModalProps, "onCancel"> & { onCancel: () => void };

export function ConnectionDialog({ onCancel, confirmLoading, ...props }: DialogProps) {
  // Portals must stay inside the native settings dialog's top layer.
  const [container] = useState(() => document.querySelector<HTMLDialogElement>("dialog.personal-settings[open]") ?? document.body);
  // Repeated Escape can send a non-cancelable close to the native parent.
  useLayoutEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      if (!confirmLoading) onCancel();
    };
    window.addEventListener("keydown", cancel, true);
    return () => window.removeEventListener("keydown", cancel, true);
  }, [confirmLoading, onCancel]);
  return (
    <Modal
      open
      centered
      width={420}
      className="mcp-dialog"
      getContainer={container}
      keyboard={false}
      cancelText="取消"
      confirmLoading={confirmLoading}
      onCancel={onCancel}
      {...props}
    />
  );
}

export function VaultPermission({ name, write }: { name: string; write: boolean }) {
  return (
    <span className="mcp-scope">
      <span>{name}</span>
      <Tag variant="filled">{write ? "可编辑" : "只读"}</Tag>
    </span>
  );
}

type RowProps = {
  name: string;
  assistant?: boolean;
  disabled?: boolean;
  onEdit?: () => void;
  onCache?: () => void;
  onRevoke: () => Promise<void>;
  permissions: ReactNode;
  children?: ReactNode;
};

export function ConnectionRow({ name, assistant, disabled, onEdit, onCache, onRevoke, permissions, children }: RowProps) {
  const { open, onOpenChange } = useChoicePopup();
  const trigger = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const action = assistant ? "撤销授权" : "撤销连接";
  async function revoke() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onRevoke();
      setConfirming(false);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <li>
      <div className="mcp-row" role="group" aria-label={name}>
        <span className="mcp-icon" aria-hidden="true">{assistant ? <RobotOutlined /> : <LinkOutlined />}</span>
        <strong>{name}</strong>
        <div className="mcp-meta">{permissions}</div>
        <div className="mcp-actions" onKeyDown={(event) => {
          // Dropdown restores focus on Escape. Don't also dismiss personal settings.
          if (open && event.key === "Escape") event.preventDefault();
        }}>
          {onEdit && <Button type="link" disabled={disabled} onClick={onEdit}>编辑权限</Button>}
          <Dropdown
            trigger={["click"]}
            placement="bottomRight"
            autoFocus
            destroyOnHidden
            open={open}
            onOpenChange={onOpenChange}
            getPopupContainer={(node) => node.closest("dialog") ?? document.body}
            classNames={{ root: "mcp-menu" }}
            menu={{
              items: [
                ...(onCache ? [{key: "cache", icon: <CloudDownloadOutlined aria-hidden />, label: "缓存本库可编辑文件"}] : []),
                {key: "revoke", danger: true, icon: <DisconnectOutlined aria-hidden />, label: action},
              ],
              onClick: ({ key }) => {
                onOpenChange(false);
                trigger.current?.focus();
                if (key === "cache") onCache?.();
                else { setError(""); setConfirming(true); }
              },
            }}
          >
            <Button type="text" ref={trigger} disabled={disabled} icon={<EllipsisOutlined />}
              aria-label={`${name} 的更多操作`} aria-haspopup="menu" aria-expanded={open} />
          </Dropdown>
        </div>
        {children && <div className="mcp-extra">{children}</div>}
      </div>
      {confirming && (
        <ConnectionDialog
          title={assistant ? "撤销笔记助手的本机授权？" : `撤销「${name}」的连接？`}
          okText={action}
          okButtonProps={{ danger: true }}
          cancelButtonProps={{ autoFocus: true }}
          confirmLoading={busy}
          onOk={revoke}
          onCancel={() => { setConfirming(false); trigger.current?.focus(); }}
        >
          {assistant ? "笔记助手将无法在此客户端访问当前笔记库。其他连接不受影响。"
            : "此连接的令牌将立即失效。要再次使用，需要重新创建连接。"}
          {error && <Alert type="error" title={error} />}
        </ConnectionDialog>
      )}
    </li>
  );
}
