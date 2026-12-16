import { AppShell, MantineProvider } from "@mantine/core";
import "@mantine/core/styles/AppShell.layer.css";
import { ConfigProvider, theme } from "antd";
import zhCN from "antd/locale/zh_CN";
import { createContext, useState, type HTMLAttributes, type ReactNode } from "react";
import { useColorScheme } from "./appearance";

export function WorkspaceTheme({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  return (
    <ConfigProvider locale={zhCN} button={{ autoInsertSpace: false }} theme={{
      algorithm: scheme === "dark" ? theme.darkAlgorithm : theme.defaultAlgorithm,
      token: { colorPrimary: "#3566ce", borderRadius: 6,
        fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif' },
    }}>
      {children}
    </ConfigProvider>
  );
}

// The assistant belongs to the workspace, but a narrow document moves its launcher into More.
function useAssistantButton() {
  const [compactNote, setCompactNote] = useState(false);
  const [launch, setLaunch] = useState<() => void>();
  return { compactNote, setCompactNote, launch, setLaunch };
}
export const AssistantButtonContext = createContext<ReturnType<typeof useAssistantButton> | null>(null);

export function WorkspaceShell({switchFeedback, ...props}: HTMLAttributes<HTMLDivElement> & {switchFeedback?: ReactNode}) {
  const scheme = useColorScheme();
  const assistantButton = useAssistantButton();
  return (
    <MantineProvider forceColorScheme={scheme}>
      <WorkspaceTheme>
        <AssistantButtonContext.Provider value={assistantButton}>
          <AppShell padding={0} transitionDuration={0} {...props} inert={switchFeedback ? true : props.inert} />
        </AssistantButtonContext.Provider>
        {switchFeedback}
      </WorkspaceTheme>
    </MantineProvider>
  );
}
