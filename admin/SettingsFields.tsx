import { type ReactNode } from 'react';
import { mergePresets, type PresetConfig, type PresetInput } from '../src';
import { Choice, Color, DateTime, FileField, ImageField, Range, Text, Toggle, Weekdays } from './ui';

type Group = Exclude<keyof PresetConfig, 'skin'>;

export type Control =
  | { kind: 'toggle' }
  | { kind: 'color'; optional?: boolean }
  | { kind: 'range'; min: number; max: number; step?: number; unit: string }
  | { kind: 'choice'; options: Record<string, string>; draw?: (value: string) => ReactNode }
  | { kind: 'text'; type?: string; multiline?: boolean; placeholder?: string }
  | { kind: 'image' }
  | { kind: 'file' }
  | { kind: 'date' }
  | { kind: 'weekdays' };

export interface Setting {
  group: Group;
  key: string;
  label: string;
  control: Control;
  help?: string;
  /** Hides the setting while it has no effect. */
  when?: (config: PresetConfig) => boolean;
}

/** Creates a setting; its name is checked against the player's type. */
export function setting<G extends Group>(group: G, key: keyof PresetConfig[G] & string, label: string, control: Control, extra: Pick<Setting, 'help' | 'when'> = {}): Setting {
  return { group, key, label, control, ...extra };
}

export function change(config: PresetInput, group: Group, key: string, value: unknown): PresetInput {
  return { ...config, [group]: { ...config[group], [key]: value } };
}

/** Draws settings from a list. Only what you change ends up in the saved style. */
export function SettingsFields({ settings, config, onChange }: { settings: Setting[]; config: PresetInput; onChange: (config: PresetInput) => void }) {
  const merged = mergePresets(config);
  return settings.filter((item) => item.when?.(merged) ?? true).map(({ group, key, label, control, help }) => {
    const value = (merged[group] as unknown as Record<string, unknown>)[key];
    const set = (next: unknown) => onChange(change(config, group, key, next));
    const id = `${group}.${key}`;
    switch (control.kind) {
      case 'toggle': return <Toggle key={id} label={label} checked={value === true} help={help} onChange={set} />;
      case 'color': return <Color key={id} label={label} value={value as string | undefined} optional={control.optional} onChange={set} />;
      case 'range': return <Range key={id} label={label} value={value as number} min={control.min} max={control.max} step={control.step} unit={control.unit} onChange={set} />;
      case 'choice': return <Choice key={id} label={label} value={value as string} options={control.options} draw={control.draw} onChange={set} />;
      case 'date': return <DateTime key={id} label={label} value={value as string | undefined} help={help} onChange={set} />;
      case 'weekdays': return <Weekdays key={id} label={label} value={value as number[]} onChange={set} />;
      case 'image': return <ImageField key={id} label={label} value={value as string | undefined} help={help} onChange={set} />;
      case 'file': return <FileField key={id} label={label} value={value as string | undefined} help={help} onChange={set} />;
      case 'text': return <Text key={id} label={label} value={(value as string | undefined) ?? ''} type={control.type} multiline={control.multiline} placeholder={control.placeholder} help={help} onChange={set} />;
    }
  });
}
