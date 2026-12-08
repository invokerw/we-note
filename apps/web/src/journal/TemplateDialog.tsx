import { Button, Input } from 'antd';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Choice from '../Choice';
import { containsEntry, entryPathOccupied } from '../entryPaths';
import type { Reading } from '../ReadingPassword';
import { localDate } from './files';
import type { JournalPreferences } from './preferences';
import { compileTemplate, renderTemplate } from './templateEngine';
import { builtins, documentPath, isTemplateFile, templateOptions } from './templates';
import type { TemplateRequest } from './useTemplateCreation';
import './templates.css';

function message(error: unknown) { return error instanceof Error ? error.message : String(error); }

type Props = {
  request: TemplateRequest; preferences: JournalPreferences; paths: string[];
  read: (path: string) => Promise<string>; reading: Pick<Reading, 'blocker' | 'authorizePath' | 'rules'>;
  create: (path: string, text: string) => Promise<void>; close: (text?: string | null) => void;
};
export default function TemplateDialog({request, preferences, paths, read, reading, create, close}: Props) {
  const {period, now} = request;
  const kind = period?.length === 4 ? 'year' : period?.length === 7 ? 'month' : 'day';
  const [selected, select] = useState(period ? preferences.defaults[kind] : 'blank');
  const [name, setName] = useState(request.path);
  const [copyPath, setCopyPath] = useState<string | null>(null);
  const [date, setDate] = useState(period ?? localDate(now));
  const [inputs, setInputs] = useState(new Map<string,string>());
  const [loaded, setLoaded] = useState<{id: string; body?: string; error?: string}>();
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [retry, setRetry] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const running = useRef(false);
  const reader = useRef(read);
  reader.current = read;
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const builtin = builtins.get(selected);
  const protectedSource = !builtin && !!reading.blocker(selected);
  useEffect(() => {
    let live = true;
    setLoaded(undefined);
    if (!builtin && !protectedSource) reader.current(selected).then(
      body => { if (live) setLoaded({id:selected, body}); },
      e => { if (live) setLoaded({id:selected, error:`无法读取模板 ${selected} · ${message(e)}`}); },
    );
    return () => { live = false; };
  }, [selected, builtin, protectedSource, retry]);
  const file = !protectedSource && loaded?.id === selected ? loaded : undefined;
  const source = builtin?.body ?? file?.body;
  const compiled = useMemo(() => {
    if (source === undefined || copyPath !== null) return {};
    try { return {template:compileTemplate(source)}; } catch (e) { return {error:message(e)}; }
  }, [source, copyPath !== null]);
  const preview = useMemo(() => {
    if (source === undefined) return {};
    try {
      const path = documentPath(copyPath ?? name);
      if (copyPath !== null) {
        if (!isTemplateFile(path, preferences.templateDirectory)) throw Error('请保存在当前模板目录中');
        return {path, text:source};
      }
      if (!compiled.template) return {};
      return {path, text:renderTemplate(compiled.template, {...preferences, path, period:date, now}, inputs)};
    } catch (e) { return {error:message(e)}; }
  }, [source, name, copyPath, compiled, preferences.directory, preferences.formats, preferences.templateDirectory, date, inputs, now]);
  const problem = error || file?.error || compiled.error || preview.error;
  function changeTemplate(value: string) { select(value); setError(''); setCopyPath(null); }
  function handleError(error: unknown) {
    const reason = message(error);
    if (reason === '操作已取消') close();
    else setError(reason);
  }
  const ruleCovers = (path: string) => reading.rules.some(rule => containsEntry(rule.path, path));
  const createsPublicCopy = !builtin && !protectedSource && preview.path && ruleCovers(selected) && !ruleCovers(preview.path);
  async function submit() {
    if (running.current || preview.text === undefined || !preview.path) return;
    running.current = true;
    setWorking(true); setError('');
    try {
      if (copyPath === null && period) { close(preview.text); return; }
      if (entryPathOccupied(preview.path, paths)) throw Error('目标位置已存在同名项目，请更换名称');
      await create(preview.path, preview.text);
      close();
    } catch (e) { handleError(e); }
    finally { running.current = false; setWorking(false); }
  }
  return <dialog ref={dialog} className="template-dialog" aria-label="创建笔记" onCancel={e => {e.preventDefault(); if (!working) close();}}>
    <form onSubmit={e => {e.preventDefault(); void submit();}}>
      <header><h2>{copyPath !== null ? '复制为我的模板' : period ? '创建笔记' : '从模板创建'}</h2></header>
      <section className="template-dialog-body">
        {copyPath !== null ? <label>模板路径<Input value={copyPath} onChange={e => {setCopyPath(e.target.value); setError('');}} /></label>
          : period ? <p className="template-target">{request.path}</p> : <>
            <label>文档路径<Input value={name} onChange={e => {setName(e.target.value);setError('');}} /></label>
            <label>文档日期<Input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          </>}
        {copyPath === null && <div><label htmlFor="create-body-template">正文模板</label>
          <Choice id="create-body-template" aria-label="正文模板" value={selected} disabled={working}
            options={templateOptions(paths, preferences.templateDirectory, selected)} onChange={changeTemplate} />
          {builtin && selected !== 'blank' && <Button type="link" size="small" onClick={() => {
            setCopyPath((preferences.templateDirectory ? preferences.templateDirectory + '/' : '') + builtin.label + '.md'); setError('');
          }}>复制为我的模板</Button>}
        </div>}
        {protectedSource && <Button onClick={() => {setError(''); void reading.authorizePath(selected).catch(handleError);}}>解锁模板</Button>}
        {source === undefined && !protectedSource && !file?.error && <p role="status">正在读取模板…</p>}
        {copyPath === null && compiled.template?.fields.map(field => <label key={field}>{field}<Input value={inputs.get(field) ?? ''}
          onChange={e => setInputs(new Map(inputs).set(field, e.target.value))} /></label>)}
        {createsPublicCopy && <p>目标位置的这份内容将可以直接阅读。</p>}
        {problem && <p role="alert">{problem}</p>}
        {(file?.error || protectedSource || (!builtin && compiled.error)) && <div className="template-recovery">
          {!protectedSource && <Button size="small" onClick={() => setRetry(n => n + 1)}>重新读取</Button>}
          <Button size="small" onClick={() => changeTemplate('blank')}>使用空白</Button>
        </div>}
        {preview.text !== undefined && selected !== 'blank' && <details><summary>正文预览</summary><pre>{preview.text}</pre></details>}
      </section>
      <footer><Button disabled={working} onClick={() => close()}>取消</Button>
        <Button type="primary" htmlType="submit" loading={working} disabled={working || preview.text === undefined}>{copyPath === null ? '创建笔记' : '保存模板'}</Button>
      </footer>
    </form>
  </dialog>;
}
