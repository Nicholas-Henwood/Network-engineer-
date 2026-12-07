/**
 * The game store (Zustand, vanilla). It owns the session, the navigation stack, settings,
 * progress and saving. The UI and the 3D world read from it and call its methods; React
 * bindings live in src/ui/hooks.ts so this file stays free of rendering code.
 */
import { createStore } from 'zustand/vanilla';
import { content } from '../../content';
import { Autosave } from '../save/autosave';
import { buildExport, parseImport, type ExportFile } from '../save/export-import';
import { migrate } from '../save/migrations';
import { encodeSaveCode, decodeSaveCode } from '../save/save-code';
import { emptySave, type Active, type Progress, type Save, type Settings } from '../save/schema';
import type { SaveStorage } from '../save/storage';
import { anchorOf, anchorOfStack, flipped, ROOT, type NavLevel } from './nav';
import { GameSession, type ActionResult, type SessionSnapshot } from './session';
import type { GameState } from './state';

export type Screen = 'title' | 'settings' | 'game';

export interface Toast {
  id: number;
  tone: 'info' | 'ok' | 'error';
  /** i18n key */
  key: string;
  params?: Readonly<Record<string, string | number>>;
}

export interface ActiveMeta {
  missionId: string;
  attemptId: string;
  startedAt: number;
}

export interface GameStoreState {
  ready: boolean;
  screen: Screen;
  /** Where Settings returns to. */
  settingsFrom: Screen;
  settings: Settings;
  progress: Progress;
  /** A saved mission in progress (shows Continue on the title screen). */
  saved: ActiveMeta | null;
  active: ActiveMeta | null;
  session: GameSession | null;
  /** Bumps on every change to the session, so views know to re-read it. */
  rev: number;
  nav: NavLevel[];
  toast: Toast | null;
  /** Asking which way a device should face before mounting it. */
  mountPrompt: { rack: string; u: number } | null;
  bootError: string | null;
}

export interface GameStoreActions {
  boot(): Promise<void>;
  startFreePlay(): void;
  continueGame(): Promise<void>;
  exitToTitle(): void;
  openSettings(): void;
  closeSettings(): void;
  updateSettings(patch: Partial<Settings>): void;
  /** Go one level deeper (or several, e.g. floor plan → row → rack). */
  goTo(levels: NavLevel | NavLevel[]): boolean;
  /** Go up one level. At the site map this leaves the game. */
  back(): void;
  /** Go up to a given depth (breadcrumbs). */
  backTo(depth: number): void;
  flip(): void;
  /** Run an action on the session and turn its result into feedback. */
  run<T>(
    fn: (s: GameSession) => ActionResult<T>,
    okKey?: string,
    okParams?: Record<string, string | number>,
  ): ActionResult<T>;
  notify(tone: Toast['tone'], key: string, params?: Record<string, string | number>): void;
  dismissToast(): void;
  setMountPrompt(p: { rack: string; u: number } | null): void;
  flush(): Promise<void>;
  exportFile(build: string): Promise<ExportFile>;
  importFile(text: string): Promise<void>;
  saveCode(): Promise<string>;
  loadSaveCode(code: string): Promise<void>;
}

export type GameStore = GameStoreState & GameStoreActions;

export interface StoreDeps {
  storage: SaveStorage;
  now?: () => number;
  /** Autosave hooks (window for pagehide, document for visibilitychange). */
  win?: ConstructorParameters<typeof Autosave>[0]['win'];
  doc?: ConstructorParameters<typeof Autosave>[0]['doc'];
  autosaveDelayMs?: number;
}

const FREE_PLAY = 'free-play';

export function freePlaySession(now: () => number, onChange: () => void): GameSession {
  return GameSession.start(
    content.sites[0]!,
    content.catalogue,
    { seed: 1, cartRails: ['kx-rails-2u'], belt: ['tablet', 'label-maker'] },
    { now, onChange },
  );
}

export function createGameStore(deps: StoreDeps) {
  const now = deps.now ?? (() => Date.now());
  let toastId = 0;

  const store = createStore<GameStore>()((set, get) => {
    const autosave = new Autosave({
      delayMs: deps.autosaveDelayMs ?? 300,
      write: async () => {
        try {
          await persist();
        } catch {
          // Storage can fail (quota, private window). The game keeps running; the title
          // screen warns about private windows.
        }
      },
      ...(deps.win ? { win: deps.win } : {}),
      ...(deps.doc ? { doc: deps.doc } : {}),
    });

    function currentSave(): Save {
      const s = get();
      const base = emptySave(now());
      base.settings = s.settings;
      base.progress = s.progress;
      if (s.session && s.active) {
        const snap = s.session.snapshot();
        const active: Active = {
          missionId: s.active.missionId,
          attemptId: s.active.attemptId,
          phase: 'do',
          startedAt: s.active.startedAt,
          elapsedMs: Math.max(0, now() - s.active.startedAt),
          engine: snap.engine as unknown as Active['engine'],
          game: snap.game,
        };
        base.active = active;
      }
      return base;
    }

    async function persist(): Promise<void> {
      const s = get();
      if (s.session && s.active) {
        const ev = s.session.takeEvidence();
        if (ev.entries.length > 0)
          await deps.storage.appendEvidence(s.active.attemptId, ev.entries, ev.start);
      }
      await deps.storage.writeSave(currentSave());
    }

    function changed(): void {
      set((s) => ({ rev: s.rev + 1 }));
      autosave.schedule();
    }

    function attach(session: GameSession, meta: ActiveMeta, nav: NavLevel[]): void {
      set({
        session,
        active: meta,
        saved: meta,
        nav,
        screen: 'game',
        rev: get().rev + 1,
        toast: null,
        mountPrompt: null,
      });
      autosave.schedule();
    }

    function setNav(nav: NavLevel[]): void {
      set({ nav, mountPrompt: null });
      get().session?.setView(nav);
    }

    return {
      ready: false,
      screen: 'title',
      settingsFrom: 'title',
      settings: emptySave(0).settings,
      progress: emptySave(0).progress,
      saved: null,
      active: null,
      session: null,
      rev: 0,
      nav: [ROOT],
      toast: null,
      mountPrompt: null,
      bootError: null,

      async boot() {
        try {
          const raw = await deps.storage.loadSave();
          if (raw !== undefined && raw !== null) {
            const save = migrate(raw);
            set({
              settings: save.settings,
              progress: save.progress,
              saved: save.active
                ? {
                    missionId: save.active.missionId,
                    attemptId: save.active.attemptId,
                    startedAt: save.active.startedAt,
                  }
                : null,
            });
          }
        } catch (e) {
          set({ bootError: e instanceof Error ? e.message : 'load-failed' });
        }
        set({ ready: true });
      },

      startFreePlay() {
        const session = freePlaySession(now, changed);
        const meta: ActiveMeta = {
          missionId: FREE_PLAY,
          attemptId: `att-${now().toString(36)}`,
          startedAt: now(),
        };
        session.log('phase', 'start free-play');
        attach(session, meta, [ROOT]);
      },

      async continueGame() {
        const raw = await deps.storage.loadSave();
        const save = migrate(raw);
        if (!save.active) return;
        const snap: SessionSnapshot = {
          engine: save.active.engine as unknown as SessionSnapshot['engine'],
          game: save.active.game as unknown as GameState,
        };
        const session = GameSession.restore(content.sites[0]!, content.catalogue, snap, {
          now,
          onChange: changed,
        });
        session.log('phase', 'resume');
        const meta: ActiveMeta = {
          missionId: save.active.missionId,
          attemptId: save.active.attemptId,
          startedAt: save.active.startedAt,
        };
        attach(session, meta, [...session.state.nav]);
      },

      exitToTitle() {
        void autosave.flush();
        set({ screen: 'title', toast: null, mountPrompt: null });
      },

      openSettings() {
        set((s) => ({
          screen: 'settings',
          settingsFrom: s.screen === 'settings' ? s.settingsFrom : s.screen,
        }));
      },

      closeSettings() {
        set((s) => ({ screen: s.settingsFrom }));
      },

      updateSettings(patch) {
        set((s) => ({ settings: { ...s.settings, ...patch } }));
        autosave.schedule();
      },

      goTo(levels) {
        const list = Array.isArray(levels) ? levels : [levels];
        const { session } = get();
        if (!session || list.length === 0) return false;
        for (const level of list) {
          const anchor = anchorOf(level);
          if (anchor) {
            const r = session.moveTo(anchor);
            if (!r.ok) {
              get().notify('error', `reason.${r.reason}`, r.detail ? { ...r.detail } : undefined);
              // Stay where we were.
              session.moveTo(anchorOfStack(get().nav));
              return false;
            }
          }
        }
        setNav([...get().nav, ...list]);
        return true;
      },

      back() {
        const { nav, session } = get();
        if (nav.length <= 1) {
          get().exitToTitle();
          return;
        }
        const next = nav.slice(0, -1);
        const top = nav[nav.length - 1];
        if (top && anchorOf(top)) session?.moveTo(anchorOfStack(next));
        setNav(next);
      },

      backTo(depth) {
        const { nav, session } = get();
        if (depth < 1 || depth >= nav.length) return;
        const next = nav.slice(0, depth);
        session?.moveTo(anchorOfStack(next));
        setNav(next);
      },

      flip() {
        const { nav } = get();
        const top = nav[nav.length - 1];
        if (!top) return;
        const f = flipped(top);
        if (f === top) return;
        setNav([...nav.slice(0, -1), f]);
      },

      run(fn, okKey, okParams) {
        const { session } = get();
        if (!session) return { ok: false, reason: 'not-here' };
        const r = fn(session);
        if (!r.ok)
          get().notify('error', `reason.${r.reason}`, r.detail ? { ...r.detail } : undefined);
        else if (okKey) get().notify('ok', okKey, okParams);
        return r;
      },

      notify(tone, key, params) {
        toastId += 1;
        set({ toast: params ? { id: toastId, tone, key, params } : { id: toastId, tone, key } });
      },

      dismissToast() {
        set({ toast: null });
      },

      setMountPrompt(p) {
        set({ mountPrompt: p });
      },

      flush() {
        return autosave.flush();
      },

      async exportFile(build) {
        await autosave.flush();
        const save = currentSave();
        const evidence: Record<string, Awaited<ReturnType<SaveStorage['loadEvidence']>>> = {};
        const attempt = get().active?.attemptId ?? get().saved?.attemptId;
        if (attempt) evidence[attempt] = await deps.storage.loadEvidence(attempt);
        return buildExport(save, evidence, build, new Date(now()));
      },

      async importFile(text) {
        const { save, evidence } = parseImport(text);
        await deps.storage.writeSave(save);
        for (const [attempt, entries] of Object.entries(evidence)) {
          await deps.storage.appendEvidence(attempt, entries, 0);
        }
        set({
          settings: save.settings,
          progress: save.progress,
          saved: save.active ? metaOf(save.active) : null,
        });
      },

      async saveCode() {
        return encodeSaveCode(get().progress, get().settings);
      },

      async loadSaveCode(code) {
        const { progress, settings } = await decodeSaveCode(code);
        set({ progress, settings });
        autosave.schedule();
        await autosave.flush();
      },
    };
  });
  return store;
}

function metaOf(a: Active): ActiveMeta {
  return { missionId: a.missionId, attemptId: a.attemptId, startedAt: a.startedAt };
}

export type GameStoreApi = ReturnType<typeof createGameStore>;
