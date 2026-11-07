import { useDisplay } from '../app/display';
import type { ThemeChoice } from '../utils/theme';
import { Segmented } from './Segmented';

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
];

/** Tema do site: segue o sistema (padrão), claro ou escuro. */
export function ThemePicker({
  tone = 'plain',
  className = '',
}: {
  tone?: 'light' | 'plain';
  className?: string;
}) {
  const { theme, setTheme } = useDisplay();
  return (
    <Segmented
      label="Tema"
      options={OPTIONS}
      value={theme}
      onChange={setTheme}
      tone={tone}
      className={className}
    />
  );
}
