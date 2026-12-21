/**
 * The packet tracer: pick two devices and step through what every device does with the frames
 * of one ping, and why. The cables each step uses light up in the racks.
 */
import { useEffect, useState } from 'react';
import { useT, type Translate } from '../../i18n';
import type { Trace, TraceStep } from '../../engine';
import type { GameSession } from '../../game/session';
import { worldUi } from '../../world/ui-store';
import { gameStore, useGame } from '../hooks';
import { hosts } from '../terminal/hosts';

function stepLines(step: TraceStep, session: GameSession, t: Translate): string[] {
  const name = (id: string) => session.engine.device(id)?.hostname ?? id;
  const lines: string[] = [];
  const what = t(`tracer.frame.${step.frame}`);
  lines.push(t(`tracer.action.${step.action}`, { device: name(step.device), what }));
  if (step.in !== null) lines.push(t('tracer.in', { iface: step.in }));
  if (step.vlan !== null) lines.push(t('tracer.vlan', { vlan: step.vlan }));
  if (step.learned) lines.push(t('tracer.learned', { mac: step.learned, iface: step.in ?? '' }));
  for (const o of step.out)
    lines.push(
      t(o.tag === null ? 'tracer.out' : 'tracer.outTagged', {
        iface: o.iface,
        to: name(o.to),
        toIface: o.toIface,
        tag: o.tag ?? 0,
      }),
    );
  if (step.blocked.length > 0) lines.push(t('tracer.blocked', { list: step.blocked.join(', ') }));
  if (step.otherVlan.length > 0)
    lines.push(t('tracer.otherVlan', { list: step.otherVlan.join(', ') }));
  return lines;
}

export function Tracer() {
  const t = useT();
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [result, setResult] = useState<Trace | null>(null);
  const [at, setAt] = useState(0);
  const step = result?.steps[at];

  useEffect(() => {
    worldUi.setState({ lit: step ? step.out.flatMap((o) => o.path) : [] });
  }, [step]);
  useEffect(
    () => () => {
      worldUi.setState({ lit: [] });
    },
    [],
  );

  if (!session) return null;
  const list = hosts(session).filter((h) => (session.engine.device(h.id)?.ips.length ?? 0) > 0);
  const src = from ?? list[0]?.id ?? '';
  const dst = to ?? list.find((h) => h.id !== src)?.id ?? '';
  const go = () => {
    const r = gameStore.getState().run((s) => s.tracePacket(src, dst));
    setResult(r.ok ? r.value : null);
    setAt(0);
  };
  const pick = (label: string, value: string, set: (v: string) => void, testId: string) => (
    <label className="block text-xs text-slate-400">
      {label}
      <select
        className="field mt-1 w-full text-sm"
        value={value}
        data-testid={testId}
        onChange={(e) => {
          set(e.target.value);
          setResult(null);
        }}
      >
        {list.map((h) => (
          <option key={h.id} value={h.id}>
            {h.name} · {session.engine.device(h.id)?.ips[0]?.addr}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="space-y-3 text-sm" data-testid="tracer-panel">
      <p className="text-xs text-slate-400">{t('tracer.intro')}</p>
      <div className="grid grid-cols-2 gap-2">
        {pick(t('tracer.from'), src, setFrom, 'tracer-from')}
        {pick(t('tracer.to'), dst, setTo, 'tracer-to')}
      </div>
      <button
        type="button"
        className="btn btn-primary w-full"
        data-testid="tracer-go"
        disabled={!src || !dst || src === dst}
        onClick={go}
      >
        {t('tracer.go')}
      </button>
      {result && (
        <>
          <p
            className={`rounded-lg p-2 ${
              result.end === 'reply'
                ? 'bg-emerald-900/40 text-emerald-100'
                : 'bg-rose-900/40 text-rose-100'
            }`}
            data-testid="tracer-end"
            data-end={result.end}
          >
            {t(`tracer.end.${result.end}`)}
          </p>
          {step && (
            <section className="space-y-2 rounded-lg bg-slate-800/60 p-2" aria-live="polite">
              <p className="text-xs text-slate-400">
                {t('tracer.step', { n: at + 1, total: result.steps.length })}
              </p>
              <div className="space-y-1" data-testid="tracer-step" data-action={step.action}>
                {stepLines(step, session, t).map((l, i) => (
                  <p key={i} className={i === 0 ? 'font-medium text-white' : 'text-slate-300'}>
                    {l}
                  </p>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn flex-1"
                  data-testid="tracer-prev"
                  disabled={at === 0}
                  onClick={() => {
                    setAt(at - 1);
                  }}
                >
                  {t('tracer.prev')}
                </button>
                <button
                  type="button"
                  className="btn btn-primary flex-1"
                  data-testid="tracer-next"
                  disabled={at >= result.steps.length - 1}
                  onClick={() => {
                    setAt(at + 1);
                  }}
                >
                  {t('tracer.next')}
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
