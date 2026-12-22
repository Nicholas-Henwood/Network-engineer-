/**
 * The tool belt (up to six slots, shown in the top bar) and the panel a tool opens in: docked on
 * the right in landscape, a sheet from the bottom in portrait. The world stays usable beside it.
 */
import { useT } from '../../i18n';
import type { ToolId } from '../../game/state';
import { useDeviceEnv, useGame } from '../hooks';
import { useWorldUi, worldUi } from '../../world/ui-store';
import { Tablet } from './Tablet';
import { Certifier } from './Certifier';
import { LabelMaker } from './LabelMaker';
import { Cleaner, LightMeter, Scope } from './FibreTools';
import { ConsoleCable, EsdStrap } from './SmallTools';
import { Terminal } from '../terminal/Terminal';

const ICON: Record<ToolId, string> = {
  tablet: '▤',
  laptop: '⌨',
  certifier: '⇆',
  'label-maker': '✎',
  'esd-strap': '⏚',
  scope: '◉',
  cleaner: '✦',
  'light-meter': '☀',
  'console-cable': '⎓',
};

function toggleTool(tool: ToolId): void {
  const open = worldUi.getState().tool;
  worldUi.setState({ tool: open === tool ? null : tool, info: null });
}

export function ToolButtons() {
  const t = useT();
  const belt = useGame((s) => s.session?.state.belt ?? []);
  const open = useWorldUi((s) => s.tool);
  return (
    <div
      className="tool-strip flex min-w-0 items-center gap-1 overflow-x-auto max-[519px]:flex-1 max-[519px]:basis-0"
      role="toolbar"
      aria-label={t('hud.tools')}
    >
      {belt.map((tool) => (
        <button
          key={tool}
          type="button"
          className={`btn btn-icon shrink-0 max-[519px]:first:ml-auto ${open === tool ? 'btn-primary' : ''}`}
          aria-label={t(`hud.tool.${tool}`)}
          aria-pressed={open === tool}
          title={t(`hud.tool.${tool}`)}
          data-testid={`tool-${tool}`}
          onClick={() => {
            toggleTool(tool);
          }}
        >
          <span aria-hidden="true">{ICON[tool]}</span>
        </button>
      ))}
    </div>
  );
}

export function ToolPanel() {
  const t = useT();
  const tool = useWorldUi((s) => s.tool);
  const env = useDeviceEnv();
  if (!tool) return null;
  const portrait = env.height > env.width;
  // A phone on its side has little height: the laptop takes the whole screen there.
  const short = !portrait && env.height < 560;
  const close = () => {
    worldUi.setState({ tool: null });
  };
  return (
    <section
      role="dialog"
      aria-label={t(`hud.tool.${tool}`)}
      data-testid={`panel-${tool}`}
      className={`panel pointer-events-auto absolute z-40 flex flex-col ${
        portrait
          ? `inset-x-0 bottom-0 rounded-b-none ${tool === 'laptop' ? 'top-[4rem]' : 'h-[62vh]'}`
          : short && tool === 'laptop'
            ? 'inset-2'
            : `bottom-[3.75rem] right-2 top-[3.5rem] ${
                tool === 'laptop'
                  ? 'w-[min(44rem,calc(100%-5rem))]'
                  : 'w-[min(26rem,calc(100%-5rem))]'
              }`
      }`}
      style={portrait ? { paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' } : undefined}
      onPointerDown={(e) => {
        e.stopPropagation();
      }}
    >
      <header className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold">{t(`hud.tool.${tool}`)}</h2>
        <button type="button" className="btn" data-testid="tool-close" onClick={close}>
          {t('hud.closeTool')}
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {tool === 'tablet' && <Tablet />}
        {tool === 'laptop' && <Terminal />}
        {tool === 'certifier' && <Certifier />}
        {tool === 'label-maker' && <LabelMaker />}
        {tool === 'esd-strap' && <EsdStrap />}
        {tool === 'scope' && <Scope />}
        {tool === 'cleaner' && <Cleaner />}
        {tool === 'light-meter' && <LightMeter />}
        {tool === 'console-cable' && <ConsoleCable />}
      </div>
    </section>
  );
}
