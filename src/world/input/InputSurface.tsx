/**
 * The input surface over the canvas. It turns pointer input into gestures and gestures into
 * camera moves and actions, and it hosts the DOM target layer: one real <button> per target,
 * positioned over the 3D object. Buttons give keyboard and screen-reader access; pointer input
 * is hit-tested against the same rectangles.
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { useT } from '../../i18n';
import { gameStore, useGame } from '../../ui/hooks';
import { activate } from '../activate';
import { buildTargetsForState } from '../targets/current';
import {
  hitTest,
  layoutTargets,
  nextInDirection,
  zoomToFit,
  type ScreenTarget,
} from '../targets/layout';
import type { Target } from '../targets/build';
import { rig, useWorldUi, worldUi } from '../ui-store';
import { Gestures, type PointerInput } from './gestures';
import { InfoCard } from './InfoCard';

/** Dragging within this distance of the free area's edge pans the view, after a short wait. */
const EDGE_PX = 28;
const EDGE_DWELL_MS = 250;
const HOVER_DELAY_MS = 350;

/**
 * Names drawn on targets keep a fixed size, so when the view is zoomed out they can overlap.
 * Keep the most useful ones (open questions, then plant, then answered questions) and hide
 * the rest until there is room. The targets themselves stay tappable.
 */
function hideCrowdedNames(buttons: Map<string, HTMLButtonElement>, laid: readonly ScreenTarget[]) {
  const rank = (l: ScreenTarget) =>
    l.target.action.type === 'plant' ? 1 : l.target.name?.startsWith('✓') ? 2 : 0;
  const placed: DOMRect[] = [];
  const named = laid.filter((l) => l.active && l.target.name).sort((a, b) => rank(a) - rank(b));
  for (const l of named) {
    const span = buttons.get(l.target.id)?.querySelector<HTMLElement>('.target-name');
    if (!span) continue;
    span.style.visibility = 'visible';
    const r = span.getBoundingClientRect();
    const hit = placed.some(
      (p) => r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top,
    );
    if (hit) span.style.visibility = 'hidden';
    else placed.push(r);
  }
}

function local(el: HTMLElement, e: { clientX: number; clientY: number }) {
  const r = el.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

export function InputSurface({ minPx }: { minPx: number }) {
  const t = useT();
  const surface = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const rev = useGame((s) => s.rev);
  const nav = useGame((s) => s.nav);
  const drag = useWorldUi((s) => s.drag);
  const focusId = useWorldUi((s) => s.focusId);
  const [cursor, setCursor] = useState<'default' | 'pointer' | 'grabbing'>('default');

  // Targets for the current level. Rebuilt when the game or the level changes.
  const targets = useMemo(
    () => buildTargetsForState(gameStore.getState()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rev, nav],
  );

  // Lay targets out whenever the camera moves, and place the buttons.
  useEffect(() => {
    const place = () => {
      const animating = rig.animating;
      const laid = animating ? [] : layoutTargets(targets, rig.cam, rig.vp, minPx);
      worldUi.setState({ laid });
      const byId = new Map(laid.map((l) => [l.target.id, l]));
      for (const [id, btn] of buttons.current) {
        const l = byId.get(id);
        if (!l || !l.active) {
          btn.dataset['active'] = 'false';
          btn.style.transform = 'translate(-9999px, -9999px)';
          if (l) {
            btn.dataset['x'] = String(Math.round(l.rect.x));
            btn.dataset['y'] = String(Math.round(l.rect.y));
          }
          continue;
        }
        btn.dataset['active'] = 'true';
        btn.style.transform = `translate(${l.rect.x}px, ${l.rect.y}px)`;
        btn.style.width = `${l.rect.w}px`;
        btn.style.height = `${l.rect.h}px`;
      }
      hideCrowdedNames(buttons.current, laid);
    };
    place();
    return rig.subscribe(place);
  }, [targets, minPx]);

  const env = (at: { x: number; y: number }) => ({ store: gameStore, minPx, at });

  // Keyboard users keep their focus in the target layer when the level changes.
  const keyboardMode = useRef(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === 'Tab' ||
        e.key === 'Enter' ||
        e.key === 'Escape' ||
        e.key.startsWith('Arrow') ||
        e.key.length === 1
      )
        keyboardMode.current = true;
    };
    const onPointer = () => {
      keyboardMode.current = false;
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, []);
  useEffect(() => {
    if (!keyboardMode.current) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const first = targets[0];
    if (!first) return;
    worldUi.setState({ focusId: first.id });
    buttons.current.get(first.id)?.focus({ preventScroll: true });
  }, [targets]);

  // Gestures.
  const hoverTimer = useRef<number | null>(null);
  /** A target just tapped or clicked: no hover card for it until the pointer leaves it. */
  const hoverQuiet = useRef<string | null>(null);
  const edge = useRef({ dx: 0, dy: 0, raf: 0, since: 0 });
  const gestures = useRef<Gestures | null>(null);
  useEffect(() => {
    const laid = () => worldUi.getState().laid;
    const zoomTowards = (x: number, y: number): boolean => {
      const under = hitTest(laid(), x, y, true);
      if (!under) return false;
      if (under.target.disabled) {
        activate(under.target, env({ x, y }));
        return true;
      }
      rig.focus(under.target.center, Math.max(rig.cam.zoom * 1.2, zoomToFit(under.target, minPx)));
      return true;
    };
    const stopEdge = () => {
      cancelAnimationFrame(edge.current.raf);
      edge.current = { dx: 0, dy: 0, raf: 0, since: 0 };
    };
    const runEdge = () => {
      const e = edge.current;
      if (e.dx === 0 && e.dy === 0) {
        e.raf = 0;
        return;
      }
      // Wait a moment first, so a port near the edge can still be reached without the view moving.
      if (performance.now() - e.since >= EDGE_DWELL_MS) rig.pan(e.dx, e.dy);
      e.raf = requestAnimationFrame(runEdge);
    };
    const quietHover = (id: string | null) => {
      hoverQuiet.current = id;
      if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    };
    gestures.current = new Gestures(
      {
        hitTest: (x, y) => hitTest(laid(), x, y),
        canDragFrom: (st) =>
          st.target.action.type === 'port' && gameStore.getState().session?.hand?.kind === 'lead',
        onTap: (st, x, y) => {
          if (st) {
            quietHover(st.target.id);
            activate(st.target, env({ x, y }));
            return;
          }
          worldUi.setState({ info: null });
          zoomTowards(x, y);
        },
        onDoubleTap: (x, y) => {
          rig.zoomAt(2, x, y);
        },
        onLongPress: (st, x, y) => {
          if (
            st.target.action.type === 'port' ||
            st.target.action.type === 'device' ||
            st.target.action.type === 'button'
          ) {
            if (st.target.action.type === 'port')
              gameStore.getState().session?.inspect(st.target.action.port);
            worldUi.setState({ info: { id: st.target.id, x, y } });
          } else {
            activate(st.target, env({ x, y }));
          }
        },
        onHover: (st, x, y) => {
          setCursor(st ? 'pointer' : 'default');
          const prev = worldUi.getState().hoverId;
          const id = st?.target.id ?? null;
          if (id === prev) return;
          if (prev) buttons.current.get(prev)?.setAttribute('data-hover', 'false');
          if (id) buttons.current.get(id)?.setAttribute('data-hover', 'true');
          worldUi.setState({ hoverId: id });
          if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current);
          if (hoverQuiet.current !== id) hoverQuiet.current = null;
          const kind = st?.target.action.type;
          if (st && (kind === 'port' || kind === 'device' || kind === 'button')) {
            hoverTimer.current = window.setTimeout(() => {
              if (hoverQuiet.current === st.target.id) return;
              worldUi.setState({ info: { id: st.target.id, x, y, hover: true } });
            }, HOVER_DELAY_MS);
          } else if (worldUi.getState().info && !st) {
            hoverTimer.current = window.setTimeout(() => {
              worldUi.setState({ info: null });
            }, HOVER_DELAY_MS);
          }
        },
        onPan: (dx, dy) => {
          rig.pan(dx, dy);
        },
        onPinch: (f, cx, cy) => {
          rig.zoomAt(f, cx, cy);
        },
        onDragStart: (st, x, y) => {
          quietHover(st.target.id);
          setCursor('grabbing');
          worldUi.setState({ info: null, drag: { fromId: st.target.id, x0: x, y0: y, x, y } });
        },
        onDragMove: (x, y) => {
          const d = worldUi.getState().drag;
          if (!d) return;
          // Edge-pan while dragging near the edge of the free area. The line's start moves with the view.
          const vp = rig.vp;
          const dx = x < vp.insetLeft + EDGE_PX ? 6 : x > vp.w - vp.insetRight - EDGE_PX ? -6 : 0;
          const dy = y < vp.insetTop + EDGE_PX ? 6 : y > vp.h - vp.insetBottom - EDGE_PX ? -6 : 0;
          const e = edge.current;
          if ((dx || dy) && !(e.dx || e.dy)) e.since = performance.now();
          e.dx = dx;
          e.dy = dy;
          if ((dx || dy) && !e.raf) e.raf = requestAnimationFrame(runEdge);
          worldUi.setState({ drag: { ...d, x, y } });
        },
        onDragEnd: (st) => {
          stopEdge();
          setCursor('default');
          const d = worldUi.getState().drag;
          worldUi.setState({ drag: null });
          if (!d || !st || st.target.action.type !== 'port' || st.target.id === d.fromId) return;
          const from = d.fromId.replace(/^port:/, '');
          const to = st.target.action.port;
          gameStore.getState().run((s) => s.connect(from, to), 'ok.connected');
        },
      },
      {
        now: () => performance.now(),
        setTimer: (fn, ms) => window.setTimeout(fn, ms),
        clearTimer: (id) => {
          window.clearTimeout(id as number);
        },
      },
    );
    return () => {
      gestures.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minPx]);

  // Wheel zoom (needs a non-passive listener to stop the page scrolling).
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(el, e);
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
      rig.zoomAt(factor, p.x, p.y);
    };
    // The view handles touch through pointer events. Cancelling touchend stops the browser's
    // compatibility click, which would otherwise land on whatever a tap just opened under the
    // finger (a "ghost click" on the mount prompt's buttons, say).
    const onTouchEnd = (e: TouchEvent) => {
      // Only touches on the view itself: cards and buttons inside it still need their clicks.
      if (e.cancelable && e.target === el) e.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  const toInput = (e: React.PointerEvent): PointerInput => {
    const p = local(e.currentTarget as HTMLElement, e);
    return { id: e.pointerId, x: p.x, y: p.y, kind: e.pointerType, buttons: e.buttons };
  };

  // Keyboard: arrows move between targets, Enter activates (via the button's click).
  const onKeyDown = (e: ReactKeyboardEvent) => {
    const dirs: Record<string, 'left' | 'right' | 'up' | 'down'> = {
      ArrowLeft: 'left',
      ArrowRight: 'right',
      ArrowUp: 'up',
      ArrowDown: 'down',
    };
    // I, the context-menu key or Shift+F10: open the focused target's info card.
    if (
      e.key === 'i' ||
      e.key === 'I' ||
      e.key === 'ContextMenu' ||
      (e.shiftKey && e.key === 'F10')
    ) {
      const id = worldUi.getState().focusId;
      const tg = targets.find((x) => x.id === id);
      const kind = tg?.action.type;
      if (!tg || (kind !== 'port' && kind !== 'device' && kind !== 'button')) return;
      e.preventDefault();
      if (tg.action.type === 'port') gameStore.getState().session?.inspect(tg.action.port);
      const l = worldUi.getState().laid.find((x) => x.target.id === tg.id);
      const x = l ? l.rect.x + l.rect.w / 2 : rig.vp.w / 2;
      const y = l ? l.rect.y + l.rect.h / 2 : rig.vp.h / 2;
      worldUi.setState({ info: { id: tg.id, x, y, keyboard: true } });
      return;
    }
    const dir = dirs[e.key];
    if (!dir) return;
    e.preventDefault();
    const all = layoutTargets(targets, rig.cam, rig.vp, minPx);
    const current = all.find((l) => l.target.id === worldUi.getState().focusId) ?? null;
    const next = nextInDirection(all, current, dir);
    if (next) focusTarget(next);
  };

  const focusTarget = (l: ScreenTarget) => {
    worldUi.setState({ focusId: l.target.id });
    if (!l.active && !l.target.disabled) {
      rig.focus(l.target.center, Math.max(rig.cam.zoom, zoomToFit(l.target, minPx)));
    } else if (!l.onScreen) {
      rig.focus(l.target.center, rig.cam.zoom);
    }
    buttons.current.get(l.target.id)?.focus({ preventScroll: true });
  };

  const onButtonFocus = (tg: Target) => {
    if (worldUi.getState().focusId === tg.id || rig.animating) {
      worldUi.setState({ focusId: tg.id });
      return;
    }
    const l = layoutTargets([tg], rig.cam, rig.vp, minPx)[0];
    if (l) focusTarget(l);
  };

  const onButtonClick = (tg: Target) => {
    const l = worldUi.getState().laid.find((x) => x.target.id === tg.id);
    const at = l
      ? { x: l.rect.x + l.rect.w / 2, y: l.rect.y + l.rect.h / 2 }
      : { x: rig.vp.w / 2, y: rig.vp.h / 2 };
    activate(tg, env(at));
  };

  const firstId = targets[0]?.id ?? null;
  const tabId = focusId && targets.some((x) => x.id === focusId) ? focusId : firstId;

  return (
    <div
      ref={surface}
      className="absolute inset-0 select-none"
      style={{ touchAction: 'none', cursor }}
      data-testid="input-surface"
      onPointerDown={(e) => {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        gestures.current?.down(toInput(e));
      }}
      onPointerMove={(e) => {
        // The mouse is on the info card: it is reading the card, not hovering what lies under it.
        // (While dragging, the surface holds the pointer, so a drag never stops here.)
        if (e.target instanceof Element && e.target.closest('[data-testid="info-card"]')) {
          if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current);
          hoverTimer.current = null;
          return;
        }
        gestures.current?.move(toInput(e));
      }}
      onPointerUp={(e) => {
        gestures.current?.up(toInput(e));
      }}
      onPointerCancel={(e) => {
        gestures.current?.cancel(toInput(e));
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && e.buttons === 0) worldUi.setState({ hoverId: null });
      }}
      onContextMenu={(e) => {
        e.preventDefault();
      }}
    >
      <div
        role="group"
        aria-label={t('hud.inView')}
        className="pointer-events-none absolute inset-0"
        onKeyDown={onKeyDown}
        data-testid="target-layer"
      >
        {targets.map((tg) => (
          <button
            key={tg.id}
            ref={(el) => {
              if (el) buttons.current.set(tg.id, el);
              else buttons.current.delete(tg.id);
            }}
            type="button"
            className="target-btn"
            data-target={tg.id}
            data-kind={tg.action.type}
            data-active="false"
            aria-disabled={tg.disabled ? 'true' : undefined}
            aria-label={t(tg.label.key, tg.label.params)}
            tabIndex={tg.id === tabId ? 0 : -1}
            onFocus={() => {
              onButtonFocus(tg);
            }}
            onClick={() => {
              onButtonClick(tg);
            }}
          >
            {tg.name && (
              <span className="target-name" aria-hidden="true">
                {tg.name}
              </span>
            )}
          </button>
        ))}
      </div>
      {drag && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <line
            x1={drag.x0}
            y1={drag.y0}
            x2={drag.x}
            y2={drag.y}
            stroke="#4f8ff7"
            strokeWidth={5}
            strokeLinecap="round"
          />
          <circle cx={drag.x} cy={drag.y} r={9} fill="#4f8ff7" />
        </svg>
      )}
      <InfoCard />
    </div>
  );
}
