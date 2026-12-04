import { Switch } from "antd";
import { useId } from "react";

export function SettingsSwitchRow({ label, description, checked, disabled, onChange }: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="settings-switch-row">
      <label htmlFor={id}>
        <span>{label}</span>
        <small id={`${id}-hint`}>{description}</small>
      </label>
      <Switch
        id={id}
        aria-label={label}
        aria-describedby={`${id}-hint`}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  );
}
