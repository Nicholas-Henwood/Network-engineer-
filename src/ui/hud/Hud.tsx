/**
 * The in-game HUD, laid out for one-handed landscape play: back and breadcrumbs top-left,
 * zoom and flip bottom-left, the held item and the cart bottom-right.
 */
import { useEffect, useState } from 'react';
import { useT } from '../../i18n';
import { crumbLabel, heldName, opticName } from '../labels';
import { sideOf } from '../../game/nav';
import type { ActionResult, GameSession } from '../../game/session';
import { rig, useWorldUi, worldUi } from '../../world/ui-store';
import { goBack, goBackTo, exitGame } from '../history';
import { gameStore, useGame, useMode } from '../hooks';
import { frameStats } from '../../world/frame-stats';
import { ToolButtons, ToolPanel } from '../tools/ToolPanel';
import { Mentor, OverlayButton, OverlayLegend, PointPanel } from './Floor';

function TopBar() {
  const t = useT();
  const nav = useGame((s) => s.nav);
  const session = useGame((s) => s.session);
  if (!session) return null;
  return (
    <div className="hud-top pointer-events-auto absolute left-0 right-0 top-0 z-30 flex min-h-[3.25rem] flex-wrap items-center gap-x-1 px-2 sm:gap-x-2">
      <button
        type="button"
        className="btn btn-icon"
        aria-label={t('hud.back')}
        data-testid="hud-back"
        onClick={goBack}
      >
        <span aria-hidden="true">←</span>
      </button>
      {/* On narrow screens the tools take the rest of the first row (scrolling sideways when
          there are many) and the current level gets a row of its own below, in full. */}
      {/* The current level always shows in full; the levels above shorten when space is short. */}
      <nav
        aria-label={t('hud.breadcrumbs')}
        className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-sm max-[519px]:order-last max-[519px]:basis-full max-[519px]:pb-1"
      >
        <ol className="flex min-w-0 items-center gap-1">
          {nav.map((level, i) => {
            const last = i === nav.length - 1;
            const label = crumbLabel(level, session, t);
            return (
              <li
                key={i}
                className={`items-center gap-1 ${last ? 'flex shrink-0' : 'hidden min-w-0 shrink min-[520px]:flex'}`}
              >
                {i > 0 && (
                  <span aria-hidden="true" className="shrink-0 text-slate-500 max-[519px]:hidden">
                    ›
                  </span>
                )}
                {last ? (
                  <span
                    aria-current="location"
                    className="rounded bg-slate-950/85 px-1.5 py-0.5 font-semibold text-white"
                    data-testid={`crumb-${i + 1}`}
                  >
                    {label}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="crumb min-w-0 truncate"
                    title={label}
                    data-testid={`crumb-${i + 1}`}
                    onClick={() => {
                      goBackTo(i + 1);
                    }}
                  >
                    {label}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      <FpsReadout />
      <ToolButtons />
      <Menu />
    </div>
  );
}

/** Settings and leaving the game, behind one button so the tools fit on a phone. */
function Menu() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        className="btn btn-icon"
        aria-label={t('hud.menu')}
        aria-expanded={open}
        data-testid="hud-menu"
        onClick={() => {
          setOpen((o) => !o);
        }}
      >
        <span aria-hidden="true">⋮</span>
      </button>
      {open && (
        <div
          className="panel absolute right-0 top-12 z-50 flex w-64 flex-col gap-1"
          role="menu"
          data-testid="hud-menu-list"
        >
          <button
            type="button"
            role="menuitem"
            className="btn justify-start"
            data-testid="hud-settings"
            onClick={() => {
              setOpen(false);
              gameStore.getState().openSettings();
            }}
          >
            {t('title.settings')}
          </button>
          <button
            type="button"
            role="menuitem"
            className="btn justify-start"
            data-testid="hud-exit"
            onClick={() => {
              setOpen(false);
              exitGame();
            }}
          >
            {t('hud.saveAndExit')}
          </button>
        </div>
      )}
    </div>
  );
}

/** Developer fps readout: add ?fps to the address. Counts frames actually drawn. */
function FpsReadout() {
  const t = useT();
  const [fps, setFps] = useState<number | null>(null);
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('fps')) return;
    let last = frameStats.frames;
    const id = window.setInterval(() => {
      setFps(frameStats.frames - last);
      last = frameStats.frames;
    }, 1000);
    return () => {
      window.clearInterval(id);
    };
  }, []);
  if (fps === null) return null;
  return (
    <span
      className="rounded bg-black/50 px-2 py-1 font-mono text-xs text-lime-300"
      data-testid="fps"
    >
      {t('hud.fps', { fps })}
    </span>
  );
}

function ViewControls() {
  const t = useT();
  const level = useGame((s) => s.nav[s.nav.length - 1]);
  const side = level ? sideOf(level) : null;
  return (
    <div
      className="pointer-events-auto absolute bottom-2 left-2 z-30 flex flex-col gap-2"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {side && (
        <button
          type="button"
          className="btn btn-icon"
          data-testid="hud-flip"
          aria-label={t('hud.flipTo', { side: t(`hud.${side === 'front' ? 'rear' : 'front'}`) })}
          onClick={() => {
            gameStore.getState().flip();
          }}
        >
          <span aria-hidden="true">⇄</span>
        </button>
      )}
      <OverlayButton />
      <button
        type="button"
        className="btn btn-icon"
        data-testid="hud-zoom-in"
        aria-label={t('hud.zoomIn')}
        onClick={() => {
          rig.zoomBy(1.6);
        }}
      >
        <span aria-hidden="true">+</span>
      </button>
      <button
        type="button"
        className="btn btn-icon"
        data-testid="hud-zoom-out"
        aria-label={t('hud.zoomOut')}
        onClick={() => {
          rig.zoomBy(1 / 1.6);
        }}
      >
        <span aria-hidden="true">−</span>
      </button>
      <button
        type="button"
        className="btn btn-icon"
        data-testid="hud-reset"
        aria-label={t('hud.resetView')}
        onClick={() => {
          rig.reset();
        }}
      >
        <span aria-hidden="true">⤢</span>
      </button>
    </div>
  );
}

/** Run a pick-up, then tell the caller if something is now in hand (phones close the tray). */
function taker(fn: (s: GameSession) => ActionResult, onTaken: (() => void) | undefined) {
  return () => {
    const r = gameStore.getState().run(fn, 'ok.pickedUp');
    if (r.ok) onTaken?.();
  };
}

function CartItems({
  session,
  compact,
  onTaken,
}: {
  session: GameSession;
  compact?: boolean;
  onTaken?: (() => void) | undefined;
}) {
  const t = useT();
  useGame((s) => s.rev);
  const { engine } = session;
  const items: { key: string; label: string; take: () => void }[] = [];
  for (const id of session.cartDevices()) {
    const d = engine.device(id);
    const m = d ? engine.catalogue.devices[d.model] : undefined;
    items.push({
      key: `d:${id}`,
      label: `${d?.hostname ?? id} · ${m?.name ?? ''}`,
      take: taker((s) => s.pickUp({ kind: 'device', device: id }), onTaken),
    });
  }
  session.state.cart.rails.forEach((kit, i) => {
    items.push({
      key: `r:${kit}:${i}`,
      label: engine.catalogue.railKits[kit]?.name ?? kit,
      take: taker((s) => s.pickUp({ kind: 'rails', kit }), onTaken),
    });
  });
  for (const cable of session.state.cart.leads) {
    const c = engine.state.cables[cable];
    const m = c ? engine.catalogue.cables[c.model] : undefined;
    items.push({
      key: `l:${cable}`,
      label: m?.name ?? cable,
      take: taker((s) => s.pickUp({ kind: 'lead', cable }), onTaken),
    });
  }
  for (const optic of session.cartOptics()) {
    items.push({
      key: `o:${optic}`,
      label: opticName(session, optic),
      take: taker((s) => s.pickUp({ kind: 'optic', optic }), onTaken),
    });
  }
  return (
    <div className="space-y-2">
      {items.length === 0 && <p className="text-sm text-slate-400">{t('hud.nothingOnCart')}</p>}
      <ul className="space-y-1">
        {items.map((it) => (
          <li key={it.key}>
            <button
              type="button"
              className="btn w-full justify-start text-left"
              data-testid={`take-${it.key}`}
              onClick={it.take}
            >
              {it.label}
            </button>
          </li>
        ))}
      </ul>
      <StockList session={session} compact={compact ?? false} onTaken={onTaken} />
    </div>
  );
}

function StockList({
  session,
  compact,
  onTaken,
}: {
  session: GameSession;
  compact: boolean;
  onTaken?: (() => void) | undefined;
}) {
  const t = useT();
  return (
    <div>
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
        {t('hud.leads')}
      </h3>
      <div className={compact ? 'flex flex-wrap gap-1' : 'grid grid-cols-2 gap-1'}>
        {session.site.stock.map((model) => {
          const { cables, optics } = session.engine.catalogue;
          const short = (cables[model]?.name ?? optics?.[model]?.name ?? model)
            .replace('patch lead, ', '')
            .replace('fibre lead, ', '')
            .replace('Power cord ', 'Power ');
          return (
            <button
              key={model}
              type="button"
              className="btn text-xs"
              data-testid={`stock-${model}`}
              onClick={taker((s) => s.pickUp({ kind: 'stock', model }), onTaken)}
            >
              {short}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function HandAndCart() {
  const t = useT();
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  const level = useGame((s) => s.nav[s.nav.length - 1]);
  const mode = useMode();
  const [open, setOpen] = useState(mode === 'computer');
  // An info card is drawn under the HUD, so the tray steps aside while one is open by a tap or long-press.
  // One that opened under a resting mouse or the keyboard focus closes when they move on.
  const pinnedCard = useWorldUi((s) => s.info !== null && !s.info.hover && !s.info.keyboard);
  if (!session || !level) return null;
  const hand = session.hand;
  const atRack = level.level === 'rack' ? level.rack : null;
  const cartHere = session.cartReachable();
  const cartAt = session.state.cart.at;
  return (
    <div
      className="pointer-events-none absolute bottom-2 right-2 z-30 flex max-w-[min(22rem,calc(100%-4.5rem))] flex-col items-end gap-2"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {atRack && open && !pinnedCard && (
        <div
          className="panel pointer-events-auto max-h-[min(60vh,22rem)] w-72 max-w-full overflow-y-auto"
          data-testid="cart-tray"
        >
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold">{t('hud.cart')}</h2>
            <span className="text-xs text-slate-400">
              {cartHere
                ? t('hud.cartHere')
                : t('hud.cartAway', { where: cartAt ?? t('hud.cartParked') })}
            </span>
          </div>
          {cartHere ? (
            <CartItems
              session={session}
              compact
              onTaken={
                mode === 'phone'
                  ? () => {
                      setOpen(false);
                    }
                  : undefined
              }
            />
          ) : (
            <button
              type="button"
              className="btn btn-primary w-full"
              data-testid="bring-cart"
              onClick={() =>
                gameStore
                  .getState()
                  .run((s) => s.moveCart(atRack), 'ok.cartMoved', { rack: atRack })
              }
            >
              {t('hud.bringCart')}
            </button>
          )}
        </div>
      )}
      <div className="pointer-events-auto flex min-w-0 max-w-full items-center gap-2">
        <div
          className="panel flex min-h-11 min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-1 py-1.5 text-sm"
          data-testid="hand"
          aria-live="polite"
        >
          <span className="text-xs uppercase tracking-wide text-slate-400">{t('hud.hand')}</span>
          <span className="min-w-0 max-w-[12rem] truncate font-medium" data-testid="hand-item">
            {hand ? heldName(hand, session, t) : t('hud.handEmpty')}
          </span>
          {hand && hand.kind !== 'cable-end' && cartHere && (
            <button
              type="button"
              className="btn text-xs"
              data-testid="put-back"
              onClick={() => gameStore.getState().run((s) => s.drop(), 'ok.putDown')}
            >
              {t('hud.putBack')}
            </button>
          )}
          {(hand?.kind === 'lead' || hand?.kind === 'optic') && (
            <button
              type="button"
              className="btn text-xs"
              data-testid="bin-lead"
              title={t('bin.label')}
              onClick={() =>
                gameStore
                  .getState()
                  .run((s) => s.discard(), hand.kind === 'lead' ? 'ok.discarded' : 'ok.opticBinned')
              }
            >
              {t(hand.kind === 'lead' ? 'bin.throw' : 'bin.throwOptic')}
            </button>
          )}
        </div>
        {atRack && (
          <button
            type="button"
            className="btn"
            data-testid="cart-toggle"
            aria-expanded={open}
            onClick={() => {
              setOpen((o) => !o);
            }}
          >
            {t('hud.cart')}
          </button>
        )}
      </div>
    </div>
  );
}

function FloorPanels() {
  const t = useT();
  const panel = useWorldUi((s) => s.panel);
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  if (!panel || !session) return null;
  const close = () => {
    worldUi.setState({ panel: null });
  };
  const openRacks = Object.keys(session.site.layout.racks).filter((r) => !session.isLocked(r));
  return (
    <div
      className="sheet-backdrop pointer-events-auto absolute inset-0 z-40 flex items-end justify-center sm:items-center"
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={panel === 'cart' ? t('hud.cart') : t('hud.stock')}
        className="panel m-2 max-h-[85vh] w-full max-w-md overflow-y-auto"
        data-testid={`${panel}-panel`}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">{panel === 'cart' ? t('hud.cart') : t('hud.stock')}</h2>
          <button type="button" className="btn" onClick={close} data-testid="panel-close">
            {t('info.close')}
          </button>
        </div>
        {panel === 'cart' ? (
          <>
            <CartItems session={session} />
            <div className="mt-3 flex flex-wrap gap-2">
              {openRacks.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="btn btn-primary"
                  data-testid={`move-cart-${r}`}
                  onClick={() => {
                    gameStore.getState().run((s) => s.moveCart(r), 'ok.cartMoved', { rack: r });
                    close();
                  }}
                >
                  {`${t('hud.cart')} → ${r}`}
                </button>
              ))}
            </div>
          </>
        ) : (
          <StockList session={session} compact={false} />
        )}
      </div>
    </div>
  );
}

function MountPrompt() {
  const t = useT();
  const prompt = useGame((s) => s.mountPrompt);
  const session = useGame((s) => s.session);
  if (!prompt || !session) return null;
  const hand = session.hand;
  const name =
    hand?.kind === 'device' ? (session.engine.device(hand.device)?.hostname ?? hand.device) : '';
  const mount = (side: 'front' | 'rear') => {
    gameStore.getState().setMountPrompt(null);
    gameStore
      .getState()
      .run((s) => s.mount(prompt.rack, prompt.u, side), 'ok.mounted', { u: prompt.u });
  };
  return (
    <div className="sheet-backdrop pointer-events-auto absolute inset-0 z-40 flex items-end justify-center sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('mount.question', { device: name })}
        className="panel m-2 w-full max-w-md"
        data-testid="mount-prompt"
      >
        <h2 className="mb-3 font-semibold">{t('mount.question', { device: name })}</h2>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className="btn btn-primary"
            data-testid="mount-front"
            autoFocus
            onClick={() => mount('front')}
          >
            {t('mount.front')}
          </button>
          <button
            type="button"
            className="btn"
            data-testid="mount-rear"
            onClick={() => mount('rear')}
          >
            {t('mount.rear')}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => gameStore.getState().setMountPrompt(null)}
          >
            {t('mount.cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}

function Toast() {
  const t = useT();
  const toast = useGame((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => {
      if (gameStore.getState().toast?.id === toast.id) gameStore.getState().dismissToast();
    }, 3800);
    return () => {
      window.clearTimeout(id);
    };
  }, [toast]);
  return (
    <div
      className="pointer-events-none absolute left-1/2 top-14 z-50 max-[519px]:top-[5.5rem] w-[min(28rem,calc(100%-1rem))] -translate-x-1/2"
      aria-live="polite"
      role="status"
    >
      {toast && (
        <div
          key={toast.id}
          data-testid="toast"
          data-tone={toast.tone}
          className={`rounded-lg px-3 py-2 text-center text-sm shadow-lg ${
            toast.tone === 'error'
              ? 'bg-rose-700 text-white'
              : toast.tone === 'ok'
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-700 text-white'
          }`}
        >
          {t(toast.key, toast.params)}
        </div>
      )}
    </div>
  );
}

export function Hud() {
  return (
    <div className="pointer-events-none absolute inset-0">
      <TopBar />
      <ViewControls />
      <HandAndCart />
      <OverlayLegend />
      <Mentor />
      <ToolPanel />
      <FloorPanels />
      <PointPanel />
      <MountPrompt />
      <Toast />
    </div>
  );
}
