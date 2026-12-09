import { Button, Input } from 'antd';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Choice from '../Choice';
import { containsEntry, entryPathOccupied } from '../entryPaths';
import type { Reading } from '../ReadingPassword';
import { localDate } from './files';
import type { JournalPreferences } from './preferences';
import { compileTemplate, renderTemplate } from './templateEngine';
import { documentPath, isTemplateFile, selectedTemplate, templateOptions } from './templates';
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
  const [choice, select] = useState<string>();
  const reference = choice ?? (period ? preferences.defaults[kind] : 'blank');
  const selected = selectedTemplate(reference, paths, preferences.templateDirectory);
  const blank = selected === 'blank';
  const fileReference = isTemplateFile(reference, preferences.templateDirectory) ? reference : selected;
  const protectedSource = fileReference !== 'blank' && !!reading.blocker(fileReference);
  const missing = blank && fileReference !== 'blank' && !protectedSource;
  const [name, setName] = useState(request.path);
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
  useEffect(() => {
    let live = true;
    setLoaded(undefined);
    if (!blank && !protectedSource) reader.current(selected).then(
      body => { if (live) setLoaded({id:selected, body}); },
      e => { if (live) setLoaded({id:selected, error:`无法读取模板 ${selected} · ${message(e)}`}); },
    );
    return () => { live = false; };
  }, [selected, blank, protectedSource, retry]);
  const file = !protectedSource && loaded?.id === selected ? loaded : undefined;
  const source = blank && fileReference === 'blank' ? '' : file?.body;
  const compiled = useMemo(() => {
    if (source === undefined) return {};
    try { return {template:compileTemplate(source)}; } catch (e) { return {error:message(e)}; }
  }, [source]);
  const preview = useMemo(() => {
    if (!compiled.template) return {};
    try {
      const path = documentPath(name);
      return {path, text:renderTemplate(compiled.template, {...preferences, path, period:date, now}, inputs)};
    } catch (e) { return {error:message(e)}; }
  }, [name, compiled, preferences.directory, preferences.formats, date, inputs, now]);
  const problem = error || (missing && `模板文件 ${reference} 已移动或删除`) || file?.error || compiled.error || preview.error;
  function changeTemplate(value: string) { select(value); setError(''); }
  function handleError(error: unknown) {
    const reason = message(error);
    if (reason === '操作已取消') close();
    else setError(reason);
  }
  const ruleCovers = (path: string) => reading.rules.some(rule => containsEntry(rule.path, path));
  const createsPublicCopy = !blank && !protectedSource && preview.path && ruleCovers(selected) && !ruleCovers(preview.path);
  async function submit() {
    if (running.current || preview.text === undefined || !preview.path) return;
    running.current = true;
    setWorking(true); setError('');
    try {
      if (period) { close(preview.text); return; }
      if (entryPathOccupied(preview.path, paths)) throw Error('目标位置已存在同名项目，请更换名称');
      await create(preview.path, preview.text);
      close();
    } catch (e) { handleError(e); }
    finally { running.current = false; setWorking(false); }
  }
  return <dialog ref={dialog} className="template-dialog" aria-label="创建笔记" onCancel={e => {e.preventDefault(); if (!working) close();}}>
    <form onSubmit={e => {e.preventDefault(); void submit();}}>
      <header><h2>{period ? '创建笔记' : '从模板创建'}</h2></header>
      <section className="template-dialog-body">
        {period ? <p className="template-target">{request.path}</p> : <>
            <label>文档路径<Input value={name} onChange={e => {setName(e.target.value);setError('');}} /></label>
            <label>文档日期<Input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          </>}
        <div><label htmlFor="create-body-template">正文模板</label>
          <Choice id="create-body-template" aria-label="正文模板" value={blank && fileReference !== 'blank' ? undefined : selected}
            placeholder="请选择正文模板" disabled={working} options={templateOptions(paths, preferences.templateDirectory)} onChange={changeTemplate} />
        </div>
        {protectedSource && <Button onClick={() => {setError(''); void reading.authorizePath(fileReference).catch(handleError);}}>解锁模板</Button>}
        {!blank && source === undefined && !protectedSource && !file?.error && <p role="status">正在读取模板…</p>}
        {compiled.template?.fields.map(field => <label key={field}>{field}<Input value={inputs.get(field) ?? ''}
          onChange={e => setInputs(new Map(inputs).set(field, e.target.value))} /></label>)}
        {createsPublicCopy && <p>目标位置的这份内容将可以直接阅读。</p>}
        {problem && <p role="alert">{problem}</p>}
        {(missing || file?.error || protectedSource || compiled.error) && <div className="template-recovery">
          {!missing && !protectedSource && <Button size="small" onClick={() => setRetry(n => n + 1)}>重新读取</Button>}
          <Button size="small" onClick={() => changeTemplate('blank')}>使用空白</Button>
        </div>}
        {preview.text !== undefined && selected !== 'blank' && <details><summary>正文预览</summary><pre>{preview.text}</pre></details>}
      </section>
      <footer><Button disabled={working} onClick={() => close()}>取消</Button>
        <Button type="primary" htmlType="submit" loading={working} disabled={working || preview.text === undefined}>创建笔记</Button>
      </footer>
    </form>
  </dialog>;
}
