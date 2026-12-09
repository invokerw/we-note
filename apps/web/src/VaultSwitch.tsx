import { Button, Spin } from 'antd';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export type SwitchAttempt = { signal: AbortSignal; setSyncing: (syncing: boolean) => void };
type OpenBook = (attempt: SwitchAttempt) => Promise<void>;
type Feedback = { name: string; syncing: boolean; error?: string; retry?: () => void };

export function useVaultSwitch(scope: string) {
  const active = useRef<AbortController | null>(null);
  const [state, setState] = useState<Feedback | null>(null);
  useLayoutEffect(() => {
    setState(null);
    return () => { active.current?.abort(); active.current = null; };
  }, [scope]);

  async function start(name: string, open: OpenBook, errorInForm = false) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const {signal} = controller;
    const setSyncing = (syncing: boolean) => {
      if (!signal.aborted) setState({name, syncing});
    };
    setSyncing(false);
    try {
      await open({signal, setSyncing});
      if (!signal.aborted) setState(null);
    } catch (cause) {
      if (signal.aborted) return;
      if (errorInForm) { setState(null); throw cause; }
      const error = cause instanceof Error ? cause.message : String(cause);
      setState({name, syncing:false, error, retry:() => void start(name, open)});
    } finally {
      controller.abort();
      if (active.current === controller) active.current = null;
    }
  }
  return {start, feedback:state && <SwitchFeedback state={state} back={() => setState(null)}/>};
}

function SwitchFeedback({state, back}: {state: Feedback; back: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const retry = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useLayoutEffect(() => { if (state.retry) retry.current?.focus(); }, [state.retry]);
  return <dialog className="vault-switch" ref={dialog} aria-label="切换笔记库" aria-modal="true"
    onKeyDown={event => event.stopPropagation()}
    onCancel={event => { event.preventDefault(); if (state.retry) back(); }}>
    {state.retry ? <div className="vault-switch-card">
      <div role="alert"><strong>无法打开「{state.name}」</strong><p>{state.error}</p></div>
      <div className="vault-switch-actions"><Button onClick={back}>返回原库</Button><Button ref={retry} type="primary" onClick={state.retry}>重试</Button></div>
    </div> : <LoadingStatus name={state.name} syncing={state.syncing}/>}
  </dialog>;
}

function LoadingStatus({name, syncing}: {name: string; syncing: boolean}) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 300);
    return () => clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return <div className="vault-switch-card" role="status">
    <Spin aria-hidden="true"/><span>{syncing ? '正在同步' : '正在打开'}「{name}」…</span>
  </div>;
}
