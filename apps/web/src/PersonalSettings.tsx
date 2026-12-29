import { JournalSettings, TemplateDirectorySettings, type JournalSettingsProps } from "./journal/JournalSettings";
import { askAction } from "./actionDialog";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button } from "antd";
import { CloseOutlined, LeftOutlined } from "@ant-design/icons";
import { checkPicture, pictureTypes } from "./api";
import FilePickerButton from "./FilePickerButton";
import AppearanceSettings from "./AppearanceSettings";
import Manager from "./plugins/Manager";
import type { UserPreferences } from "./preferences";

export type ProfileRequest = (
  action: "me" | "avatar" | "saveAvatar" | "password",
  body?: Record<string, string>,
) => Promise<{ avatar?: string; email?: string; role?: string }>;
export function useAccountProfile(request: ProfileRequest) {
  const [email, setEmail] = useState("");
  const [admin, setAdmin] = useState(false);
  const [avatar, setAvatar] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, reload] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([request("me"), request("avatar")])
      .then(([user, image]) => {
        if (active) {
          setEmail(user.email || "");
          setAdmin(user.role === "system_admin");
          setAvatar(image.avatar || "");
          setError("");
        }
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : String(e));
          setEmail("");
          setAdmin(false);
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => {
      active = false;
    };
  }, [request, revision]);
  return {
    email,
    admin,
    avatar,
    error,
    loading,
    retry: () => reload((r) => r + 1),
    saveAvatar: async (value: string) => {
      await request("saveAvatar", { avatar: value });
      setAvatar(value);
    },
  };
}
function Avatar({ src }: { src: string }) {
  return src ? (
    <img src={src} alt="" />
  ) : (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-9 16-9 16 0" />
    </svg>
  );
}
export function SettingsButton({
  avatar,
  open,
}: {
  avatar: string;
  open: () => void;
}) {
  return (
    <button
      className="library-avatar"
      aria-label="打开个人设置"
      title="打开个人设置"
      onClick={open}
    >
      <Avatar src={avatar} />
    </button>
  );
}
async function thumbnail(file: File) {
  checkPicture(file);
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const size = Math.min(img.naturalWidth, img.naturalHeight);
    canvas
      .getContext("2d")!
      .drawImage(
        img,
        (img.naturalWidth - size) / 2,
        (img.naturalHeight - size) / 2,
        size,
        size,
        0,
        0,
        192,
        192,
      );
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
export default function PersonalSettings(props: {
  initialSection?: string;
  profile: ReturnType<typeof useAccountProfile>;
  request: ProfileRequest;
  phone: boolean;
  close: () => void;
  confirmLeave: () => Promise<boolean>;
  logout: () => void;
  preferences: UserPreferences;
  updatePluginSetting: (id: string, value: unknown) => void;
  mcp?: ReactNode;
  audit?: ReactNode;
  shares?: ReactNode;
  appIcon?: ReactNode;
  vaultManager?: ReactNode;
  exportPanel: ReactNode;
  journal?: JournalSettingsProps;
  sync?: ReactNode;
  clientUpdate?: ReactNode;
  serverOrigin?: string;
  requiresLogin?: boolean;
  manage?: ReactNode;
}) {
  const { profile, phone } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const lastCategory = useRef<HTMLButtonElement>(null);
  const [section, setSection] = useState(props.initialSection ?? (phone ? "" : "账户与安全"));
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [password, showPassword] = useState(false);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    if (phone && !section) lastCategory.current?.focus({ preventScroll: true });
  }, [phone, section]);
  function back() {
    if (!busy) {
      if (phone && section) setSection("");
      else props.close();
    }
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  const categories = [
    "账户与安全",
    ...(props.vaultManager ? ["笔记库管理"] : []),
    "外观",
    ...(props.journal ? ["日历与日记", "模板目录"] : []),
    "编辑与插件",
    "导出/导入",
    ...(props.mcp ? ["MCP 连接"] : []),
    ...(props.shares ? ["我的分享"] : []),
    ...(props.sync ? ["设备与同步"] : []),
    ...(props.clientUpdate ? ["客户端更新"] : []),
  ];
  return (
    <dialog
      ref={dialog}
      className="personal-settings"
      aria-label="个人设置"
      onCancel={(e) => {
        e.preventDefault();
        back();
      }}
    >
      <header className={phone ? "settings-phone-header" : undefined}>
        {phone && section && (
          <Button
            type="text"
            autoFocus
            icon={<LeftOutlined />}
            aria-label="返回设置分类"
            title="返回设置分类"
            disabled={busy}
            onClick={back}
          />
        )}
        <h2>{phone && section ? section : "个人设置"}</h2>
        <Button
          type="text"
          icon={<CloseOutlined />}
          aria-label="关闭个人设置"
          title="关闭个人设置"
          disabled={busy}
          onClick={props.close}
        />
      </header>
      <div className="settings-layout">
        <nav aria-label="设置分类" hidden={Boolean(phone && section)}>
          {categories.map((name) => (
            <button
              key={name}
              disabled={busy}
              aria-current={name === section ? "page" : undefined}
              onClick={event => {
                lastCategory.current = event.currentTarget;
                setSection(name);
                setMessage("");
              }}
            >
              {name}
            </button>
          ))}
          {props.manage}
        </nav>
        {section && (
          <section className="settings-detail" key={section}>
            {!phone && <h3>{section}</h3>}
            {section === "账户与安全" && (
              <>
                <div className="profile-heading">
                  <span className="library-avatar">
                    <Avatar src={preview || profile.avatar} />
                  </span>
                  <strong>
                    {profile.email || (props.sync ? "本地使用" : "当前账户")}
                  </strong>
                </div>
                {props.serverOrigin && <p>当前服务器 <span>{props.serverOrigin}</span></p>}
                {props.requiresLogin ? (
                  <p role="status">测试包重启后可以继续编辑本地笔记，重新登录即可同步。</p>
                ) : profile.loading ? (
                  <p role="status">正在连接账号…</p>
                ) : profile.error && (
                  <div role="status">
                    <p>账号连接失败。{profile.error}</p>
                    {props.serverOrigin && <p>可以重试，或退出登录后切换服务器。</p>}
                    <button onClick={profile.retry}>重新连接</button>
                  </div>
                )}
                {profile.email && (
                  <>
                    <fieldset disabled={busy}>
                      <FilePickerButton
                        label="更换头像"
                        accept={pictureTypes}
                        disabled={busy}
                        onSelect={file => run(async () => setPreview(await thumbnail(file)))}
                      />
                      {preview && (
                        <>
                          <button
                            onClick={() =>
                              run(async () => {
                                await profile.saveAvatar(preview);
                                setPreview("");
                                setMessage("头像已保存");
                              })
                            }
                          >
                            保存头像
                          </button>
                          <button onClick={() => setPreview("")}>
                            取消更换
                          </button>
                        </>
                      )}
                      {profile.avatar && (
                        <button
                          onClick={async () => {
                            if ((await askAction("恢复默认头像？", "恢复默认头像")))
                              void run(async () => {
                                await profile.saveAvatar("");
                                setPreview("");
                              });
                          }}
                        >
                          恢复默认头像
                        </button>
                      )}
                    </fieldset>
                    <button
                      disabled={busy}
                      className="profile-action"
                      aria-expanded={password}
                      onClick={() => showPassword((v) => !v)}
                    >
                      修改密码
                    </button>
                    {password && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const form = new FormData(e.currentTarget);
                          void run(async () => {
                            const next = String(form.get("new"));
                            if (next !== form.get("confirm"))
                              throw Error("两次输入的新密码不一致");
                            if (!await props.confirmLeave()) return;
                            await props.request("password", {
                              current_password: String(form.get("current")),
                              new_password: next,
                            });
                            await askAction("密码已修改，请重新登录。", "重新登录", true);
                            props.logout();
                          });
                        }}
                      >
                        <fieldset disabled={busy}>
                          <label>
                            当前密码
                            <input
                              name="current"
                              type="password"
                              autoComplete="current-password"
                              required
                            />
                          </label>
                          <label>
                            新密码
                            <input
                              name="new"
                              type="password"
                              autoComplete="new-password"
                              minLength={8}
                              required
                            />
                          </label>
                          <label>
                            确认新密码
                            <input
                              name="confirm"
                              type="password"
                              autoComplete="new-password"
                              minLength={8}
                              required
                            />
                          </label>
                          <button>确认修改密码</button>
                        </fieldset>
                      </form>
                    )}
                    {props.audit && (
                      <details>
                        <summary>账户活动</summary>
                        {props.audit}
                      </details>
                    )}
                  </>
                )}
                {(profile.email || props.sync) && (
                  <button className="profile-logout"
                    disabled={busy}
                    onClick={async () => {
                      if (await props.confirmLeave()) props.logout();
                    }}
                  >
                    {props.requiresLogin ? "重新登录" : "退出登录"}
                  </button>
                )}
              </>
            )}
            {section === "外观" && <><AppearanceSettings />{props.appIcon}</>}
            {section === "日历与日记" && props.journal && <JournalSettings {...props.journal} />}
            {section === "模板目录" && props.journal && <TemplateDirectorySettings {...props.journal} />}
            {section === "编辑与插件" && (
              <Manager
                preferences={props.preferences}
                updatePluginSetting={props.updatePluginSetting}
              />
            )}
            {section === "MCP 连接" && props.mcp}
            {section === "导出/导入" && props.exportPanel}
            {section === "笔记库管理" && props.vaultManager}
            {section === "我的分享" && props.shares}
            {section === "设备与同步" && props.sync}
            {section === "客户端更新" && props.clientUpdate}
            {message && <p role="status">{message}</p>}
          </section>
        )}
      </div>
    </dialog>
  );
}
