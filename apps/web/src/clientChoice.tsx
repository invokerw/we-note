import { createRoot } from 'react-dom/client';
import { ConfigProvider, theme } from 'antd';
import Choice from './Choice';

type Option = { value: string; label: string };

export function mountClientChoice(host: HTMLElement, id: string, label: string, changed: () => void) {
  const root = createRoot(host);
  let options: Option[] = [], value = '', disabled = false;
  function render() {
    const dark = host.closest('.auth-style-night');
    root.render(<ConfigProvider theme={{ algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm }}>
      <Choice<string> id={id} aria-label={label} options={options} value={value || undefined} disabled={disabled}
        onChange={next => { value = next; render(); changed(); }} />
    </ConfigProvider>);
  }
  const entry = host.closest('.sync-entry');
  if (entry) new MutationObserver(render).observe(entry, {attributes: true, attributeFilter: ['class']});
  render();
  return {
    get options() { return options; },
    get label() { return options.find(option => option.value === value)?.label; },
    get value() { return value; },
    set value(next: string) { value = next; render(); },
    set disabled(next: boolean) { disabled = next; render(); },
    setOptions(next: Option[], selected = next[0]?.value || '') { options = next; value = selected; render(); },
  };
}
