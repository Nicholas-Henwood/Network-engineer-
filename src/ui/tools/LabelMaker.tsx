/**
 * The label maker: compose a label that follows the site scheme (rack, lowest U, port), check
 * its shape, print it. Printed labels are stuck on from a port's or device's info card.
 */
import { useState } from 'react';
import { useT } from '../../i18n';
import type { DeviceState } from '../../engine';
import type { GameSession } from '../../game/session';
import { composeDeviceLabel, composePortId, labelShape } from '../../curriculum/labels';
import { gameStore, useGame } from '../hooks';

interface EndPick {
  rack: string;
  device: string;
  port: string;
}

function rackDevices(session: GameSession, rack: string): (DeviceState & { u: number })[] {
  const out: (DeviceState & { u: number })[] = [];
  for (const d of Object.values(session.engine.state.devices)) {
    if (d.location.kind === 'rack' && d.location.rack === rack) out.push({ ...d, u: d.location.u });
  }
  return out.sort((a, b) => b.u - a.u);
}

/** Ports a lead can go in: data, management and panel ports (not power, not decoration). */
function labelPorts(session: GameSession, deviceId: string): { name: string; label: string }[] {
  const m = session.engine.model(deviceId);
  return (m?.ports ?? [])
    .filter((p) => p.role === 'network' || p.role === 'mgmt' || p.role === 'passive')
    .map((p) => ({ name: p.name, label: p.label }));
}

function compose(session: GameSession, pick: EndPick): string {
  const d = session.engine.device(pick.device);
  const port = labelPorts(session, pick.device).find((p) => p.name === pick.port);
  if (d?.location.kind !== 'rack' || !port) return '';
  return composePortId(pick.rack, d.location.u, port.label);
}

function EndPicker({
  session,
  n,
  value,
  onChange,
}: {
  session: GameSession;
  n: number;
  value: EndPick;
  onChange: (v: EndPick) => void;
}) {
  const t = useT();
  const racks = Object.keys(session.site.layout.racks).filter((r) => !session.isLocked(r));
  const devices = rackDevices(session, value.rack);
  const ports = value.device ? labelPorts(session, value.device) : [];
  return (
    <fieldset className="rounded-lg border border-white/10 p-2">
      <legend className="px-1 text-xs text-slate-400">{t('labels.end', { n })}</legend>
      <div className="grid grid-cols-3 gap-1">
        <label className="text-xs text-slate-400">
          {t('labels.rack')}
          <select
            className="field mt-0.5 w-full text-sm"
            value={value.rack}
            data-testid={`label-end${n}-rack`}
            onChange={(e) => {
              onChange({ rack: e.target.value, device: '', port: '' });
            }}
          >
            {racks.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-400">
          {t('labels.u')}
          <select
            className="field mt-0.5 w-full text-sm"
            value={value.device}
            data-testid={`label-end${n}-device`}
            onChange={(e) => {
              onChange({ ...value, device: e.target.value, port: '' });
            }}
          >
            <option value="">–</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {`U${String(d.u).padStart(2, '0')} ${d.hostname}`}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-400">
          {t('labels.port')}
          <select
            className="field mt-0.5 w-full text-sm"
            value={value.port}
            data-testid={`label-end${n}-port`}
            onChange={(e) => {
              onChange({ ...value, port: e.target.value });
            }}
          >
            <option value="">–</option>
            {ports.map((p) => (
              <option key={p.name} value={p.name}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </fieldset>
  );
}

export function LabelMaker() {
  const t = useT();
  const session = useGame((s) => s.session);
  const nav = useGame((s) => s.nav);
  useGame((s) => s.rev);
  const here = (() => {
    for (let i = nav.length - 1; i >= 0; i--) {
      const l = nav[i];
      if (l?.level === 'rack') return l.rack;
    }
    return Object.keys(session?.site.layout.racks ?? {})[0] ?? '';
  })();
  const [mode, setMode] = useState<'lead' | 'device'>('lead');
  const [a, setA] = useState<EndPick>({ rack: here, device: '', port: '' });
  const [b, setB] = useState<EndPick>({ rack: here, device: '', port: '' });
  const [dev, setDev] = useState<{ rack: string; device: string }>({ rack: here, device: '' });
  /** The player's own edit of the text, kept while the composed label stays the same. */
  const [edited, setEdited] = useState<{ text: string; base: string } | null>(null);

  // The composed label fills the text box; the player can still edit it before printing.
  const composed = (() => {
    if (!session) return '';
    if (mode === 'device') {
      const d = session.engine.device(dev.device);
      return d?.location.kind === 'rack'
        ? composeDeviceLabel(dev.rack, d.location.u, d.hostname)
        : '';
    }
    const ea = compose(session, a);
    const eb = compose(session, b);
    return ea && eb ? `${ea} / ${eb}` : '';
  })();
  const text = edited && edited.base === composed ? edited.text : composed;

  if (!session) return null;
  const racks = Object.keys(session.site.layout.racks).filter((r) => !session.isLocked(r));
  const flagged = text.trim() !== '' && labelShape(text) === null;
  const printed = session.state.labels;

  return (
    <div className="space-y-3 text-sm" data-testid="label-maker">
      <p className="text-xs text-slate-400">{t('labels.intro')}</p>
      <div className="flex gap-1" role="radiogroup">
        {(['lead', 'device'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={mode === k}
            className={`btn flex-1 text-xs ${mode === k ? 'btn-primary' : ''}`}
            data-testid={`label-mode-${k}`}
            onClick={() => {
              setMode(k);
              setEdited(null);
            }}
          >
            {t(k === 'lead' ? 'labels.forLead' : 'labels.forDevice')}
          </button>
        ))}
      </div>
      {mode === 'lead' ? (
        <>
          <EndPicker session={session} n={1} value={a} onChange={setA} />
          <EndPicker session={session} n={2} value={b} onChange={setB} />
        </>
      ) : (
        <div className="grid grid-cols-2 gap-1">
          <label className="text-xs text-slate-400">
            {t('labels.rack')}
            <select
              className="field mt-0.5 w-full text-sm"
              value={dev.rack}
              data-testid="label-device-rack"
              onChange={(e) => {
                setDev({ rack: e.target.value, device: '' });
              }}
            >
              {racks.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-slate-400">
            {t('labels.device')}
            <select
              className="field mt-0.5 w-full text-sm"
              value={dev.device}
              data-testid="label-device-device"
              onChange={(e) => {
                setDev({ ...dev, device: e.target.value });
              }}
            >
              <option value="">–</option>
              {rackDevices(session, dev.rack).map((d) => (
                <option key={d.id} value={d.id}>
                  {`U${String(d.u).padStart(2, '0')} ${d.hostname}`}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <label className="block text-xs text-slate-400">
        {t('labels.text')}
        <input
          className="field mt-0.5 w-full font-mono text-sm"
          value={text}
          data-testid="label-text"
          autoCapitalize="characters"
          spellCheck={false}
          onChange={(e) => {
            setEdited({ text: e.target.value, base: composed });
          }}
        />
      </label>
      {flagged && (
        <p className="text-xs text-amber-300" data-testid="label-flag">
          {t('labels.breaksScheme')}
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary w-full"
        data-testid="label-print"
        disabled={text.trim() === ''}
        onClick={() => {
          // The text stays, so a second copy (for the lead's other end) is one more tap.
          gameStore.getState().run((s) => s.printLabel(text), 'ok.labelPrinted');
        }}
      >
        {t('labels.print')}
      </button>
      <section>
        <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
          {t('labels.printed')}
        </h4>
        {printed.length === 0 ? (
          <p className="text-xs text-slate-400">{t('labels.nonePrinted')}</p>
        ) : (
          <ul className="space-y-1" data-testid="printed-labels">
            {printed.map((l, i) => (
              <li
                key={`${i}-${l}`}
                className="rounded bg-white px-2 py-1 font-mono text-xs text-black"
              >
                {l}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-xs text-slate-400">{t('labels.howToStick')}</p>
      </section>
    </div>
  );
}
