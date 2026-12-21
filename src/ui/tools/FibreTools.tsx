/**
 * The fibre tools: inspection scope, cleaner, and the light tester (light source, power meter
 * and visual fault locator). All of them work on lead ends in your hand; the light tester can
 * also plug into an empty fibre panel port, from that port's info card.
 */
import { useT, type Translate } from '../../i18n';
import { latestFibreTest, type EndFace, type FibreEnd, type FibreTestRecord } from '../../engine';
import type { GameSession, LightUnit } from '../../game/session';
import { gameStore, useGame } from '../hooks';

const endNo = (end: 'a' | 'b') => (end === 'a' ? 1 : 2);

/** The fibre lead ends in hand; copper and power leads have nothing to look at. */
function fibreEnds(session: GameSession): { cable: string; end: 'a' | 'b' }[] {
  const { engine } = session;
  return session
    .heldEnds()
    .filter((e) => engine.catalogue.cables[engine.state.cables[e.cable]?.model ?? '']?.fibre);
}

function HoldALead() {
  const t = useT();
  return (
    <p className="rounded-lg bg-slate-800/60 p-2 text-sm text-slate-300" data-testid="hold-a-lead">
      {t('fibre.holdLead')}
    </p>
  );
}

/** What the scope shows: two fibre ends in a duplex plug, with whatever is on them. */
function EndFacePicture({ face, label }: { face: EndFace; label: string }) {
  const one = (cx: number) => (
    <g key={cx}>
      <circle cx={cx} cy={60} r={50} fill="#d9dde2" />
      <circle cx={cx} cy={60} r={22} fill="#aeb6bf" />
      <circle cx={cx} cy={60} r={9} fill="#f8fafc" />
      {face === 'dust' &&
        [
          [-14, -12, 3],
          [6, 4, 4],
          [15, -20, 2.5],
          [-22, 18, 3.5],
          [3, -7, 2.5],
          [24, 14, 3],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={cx + (x ?? 0)} cy={60 + (y ?? 0)} r={r} fill="#30363d" />
        ))}
      {face === 'oil' && (
        <path
          d={`M${cx - 34} 52 C${cx - 24} 22 ${cx + 20} 26 ${cx + 30} 50 C${cx + 36} 76 ${cx + 4} 92 ${cx - 16} 84 C${cx - 32} 78 ${cx - 38} 66 ${cx - 34} 52 Z`}
          fill="#5b4a1f"
          fillOpacity={0.55}
          stroke="#3d3213"
          strokeWidth={2}
        />
      )}
      {face === 'damaged' && (
        <path
          d={`M${cx - 36} 30 L${cx - 4} 58 L${cx + 6} 66 L${cx + 34} 96`}
          stroke="#1f2937"
          strokeWidth={4}
          fill="none"
        />
      )}
    </g>
  );
  return (
    <svg
      viewBox="0 0 240 120"
      role="img"
      aria-label={label}
      className="w-full max-w-xs rounded-lg bg-slate-950"
      data-testid="end-face"
      data-face={face}
    >
      {[60, 180].map(one)}
    </svg>
  );
}

export function Scope() {
  const t = useT();
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  if (!session) return null;
  const ends = fibreEnds(session);
  return (
    <div className="space-y-3 text-sm" data-testid="scope-panel">
      <p className="text-xs text-slate-400">{t('fibre.scopeIntro')}</p>
      {ends.length === 0 && <HoldALead />}
      {ends.map(({ cable, end }) => {
        const last = latestFibreTest(session.engine.state, 'scope', `${cable}/${end}`);
        const n = endNo(end);
        return (
          <section key={end} className="space-y-2 rounded-lg bg-slate-800/60 p-2">
            <button
              type="button"
              className="btn btn-primary w-full"
              data-testid={`scope-${end}`}
              onClick={() => gameStore.getState().run((s) => s.scopeEnd(end))}
            >
              {t('fibre.look', { n })}
            </button>
            {last?.face && (
              <>
                <EndFacePicture face={last.face} label={t(`fibre.face.${last.face}`)} />
                <p
                  className={last.pass ? 'text-emerald-300' : 'text-rose-200'}
                  data-testid={`scope-result-${end}`}
                  data-pass={String(last.pass)}
                >
                  {t(`fibre.face.${last.face}`)}
                </p>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function Cleaner() {
  const t = useT();
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  if (!session) return null;
  const ends = fibreEnds(session);
  return (
    <div className="space-y-3 text-sm" data-testid="cleaner-panel">
      <p className="text-xs text-slate-400">{t('fibre.cleanerIntro')}</p>
      {ends.length === 0 && <HoldALead />}
      {ends.map(({ end }) => (
        <button
          key={end}
          type="button"
          className="btn btn-primary w-full"
          data-testid={`clean-${end}`}
          onClick={() =>
            gameStore.getState().run((s) => s.cleanEnd(end), 'ok.cleaned', { n: endNo(end) })
          }
        >
          {t('fibre.clean', { n: endNo(end) })}
        </button>
      ))}
    </div>
  );
}

function whereText(session: GameSession, at: FibreEnd, t: Translate): string {
  if (at.kind === 'port') return t('certifier.at', { port: at.port });
  const c = session.engine.state.cables[at.cable];
  const name = session.engine.catalogue.cables[c?.model ?? '']?.name ?? at.cable;
  const far = c?.ends[at.end === 'a' ? 'b' : 'a'];
  return far ? t('fibre.onLeadFrom', { name, port: far }) : t('fibre.onLead', { name });
}

function resultText(r: FibreTestRecord, t: Translate): string {
  if (r.kind === 'vfl') {
    if (r.glows === null || r.glows === undefined) return t('fibre.result.noGlow');
    return t(r.pass ? 'fibre.result.crossed' : 'fibre.result.straight', { n: r.glows });
  }
  if (r.lossDb === null || r.lossDb === undefined) return t('fibre.result.noLight');
  return t('fibre.result.loss', {
    loss: r.lossDb.toFixed(2),
    budget: (r.budgetDb ?? 0).toFixed(2),
    connectors: r.connectors ?? 0,
    m: (r.lengthM ?? 0).toFixed(0),
  });
}

export function LightMeter() {
  const t = useT();
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  if (!session) return null;
  const { light } = session.state;
  const ends = fibreEnds(session);
  const tests = [...(session.engine.state.fibreTests ?? [])]
    .filter((r) => r.kind !== 'scope')
    .reverse()
    .slice(0, 6);
  const units: LightUnit[] = ['source', 'meter'];
  const ready = light.source !== null && light.meter !== null;
  return (
    <div className="space-y-3 text-sm" data-testid="light-panel">
      <p className="text-xs text-slate-400">{t('fibre.lightIntro')}</p>
      {units.map((unit) => {
        const at = light[unit];
        return (
          <div key={unit} className="space-y-2 rounded-lg bg-slate-800/60 p-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium">{t(`fibre.${unit}`)}</p>
                <p className="text-xs text-slate-400" data-testid={`light-${unit}-at`}>
                  {at ? whereText(session, at, t) : t('certifier.onBelt')}
                </p>
              </div>
              {at && (
                <button
                  type="button"
                  className="btn shrink-0 text-xs"
                  data-testid={`light-collect-${unit}`}
                  onClick={() =>
                    gameStore.getState().run((s) => s.collectLight(unit), 'ok.lightCollected')
                  }
                >
                  {t('certifier.collect')}
                </button>
              )}
            </div>
            {!at &&
              ends.map(({ end }) => (
                <button
                  key={end}
                  type="button"
                  className="btn w-full text-xs"
                  data-testid={`light-${unit}-${end}`}
                  onClick={() =>
                    gameStore.getState().run((s) => s.lightOnLead(unit, end), 'ok.lightPlaced')
                  }
                >
                  {t('fibre.putOn', { n: endNo(end) })}
                </button>
              ))}
          </div>
        );
      })}
      {!ready && <p className="text-xs text-slate-400">{t('fibre.lightPlace')}</p>}
      <div className="grid grid-cols-1 gap-2">
        <button
          type="button"
          className="btn btn-primary"
          data-testid="test-loss"
          disabled={!ready}
          onClick={() => gameStore.getState().run((s) => s.testLight('loss'))}
        >
          {t('fibre.testLoss')}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          data-testid="test-vfl"
          disabled={!ready}
          onClick={() => gameStore.getState().run((s) => s.testLight('vfl'))}
        >
          {t('fibre.testVfl')}
        </button>
      </div>
      {ends.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('fibre.inHand')}
          </h4>
          {ends.map(({ end }) => (
            <button
              key={end}
              type="button"
              className="btn w-full"
              data-testid={`flip-${end}`}
              onClick={() =>
                gameStore.getState().run((s) => s.flipLead(end), 'ok.flipped', { n: endNo(end) })
              }
            >
              {t('fibre.flip', { n: endNo(end) })}
            </button>
          ))}
        </section>
      )}
      {tests.length > 0 && (
        <section>
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('certifier.history')}
          </h4>
          <ul className="space-y-1" data-testid="light-results">
            {tests.map((r) => (
              <li
                key={r.id}
                className={`rounded-lg p-2 text-xs ${
                  r.pass ? 'bg-emerald-900/40 text-emerald-100' : 'bg-rose-900/40 text-rose-100'
                }`}
                data-pass={String(r.pass)}
              >
                <p className="font-semibold">
                  {t(r.kind === 'loss' ? 'fibre.lossTest' : 'fibre.vflTest')}:{' '}
                  {t(r.pass ? 'certifier.passed' : 'certifier.failed')}
                </p>
                <p>{resultText(r, t)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
