/**
 * The game store (Zustand, vanilla). It owns the session, the navigation stack, settings,
 * progress and saving. The UI and the 3D world read from it and call its methods; React
 * bindings live in src/ui/hooks.ts so this file stays free of rendering code.
 */
import { createStore } from 'zustand/vanilla';
import { content } from '../../content';
import { ToolSchema } from '../../content/schema';
import { Autosave } from '../save/autosave';
import { buildExport, parseImport, type ExportFile } from '../save/export-import';
import { migrate } from '../save/migrations';
import { encodeSaveCode, decodeSaveCode } from '../save/save-code';
import { emptySave, type Active, type Progress, type Save, type Settings } from '../save/schema';
import type { SaveStorage } from '../save/storage';
import { anchorOf, anchorOfStack, flipped, ROOT, type NavLevel } from './nav';
import { GameSession, type ActionResult, type SessionSnapshot } from './session';
import { missionContext, startMission as newMissionSession } from './missions';
import { pickReview, recordReview } from './reviews';
import type { Score } from '../curriculum/runner';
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
  /**
   * Bumped on each world-clock tick. Counters and tables move on a tick, but nothing the 3D
   * scene draws does, so the scene redraws on `rev` only.
   */
  clock: number;
  nav: NavLevel[];
  toast: Toast | null;
  /** Asking which way a device should face before mounting it. */
  mountPrompt: { rack: string; u: number } | null;
  bootError: string | null;
  /** The act whose export reminder should be shown now, if any. */
  exportReminder: number | null;
}

export interface GameStoreActions {
  boot(): Promise<void>;
  startFreePlay(): void;
  /** Start a fresh attempt at a mission. */
  startMission(id: string): boolean;
  /** Start a review shift: an incident the player has the skills for. Null if none is open. */
  startReview(): string | null;
  /** Close the quiz, score the attempt and record it in progress. */
  finishMission(): ActionResult<Score>;
  /** Leave a finished (or abandoned) attempt: nothing left to continue. */
  endAttempt(): Promise<void>;
  /** Move the world clock on (called by the UI's timer while playing). */
  tick(ms: number): void;
  dismissExportReminder(): void;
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
  /** Ask the browser to keep our storage (navigator.storage.persist). */
  requestPersist?: () => Promise<boolean>;
}

const FREE_PLAY = 'free-play';

export function freePlaySession(now: () => number, onChange: () => void): GameSession {
  return GameSession.start(
    content.sites[0]!,
    content.catalogue,
    {
      seed: 1,
      cartRails: ['kx-rails-2u'],
      belt: [...ToolSchema.options],
    },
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
          phase: s.session.phase ?? 'do',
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
      clock: 0,
      nav: [ROOT],
      toast: null,
      mountPrompt: null,
      bootError: null,
      exportReminder: null,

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

      startMission(id) {
        const prev = get().progress.missions[id];
        const attempts = (prev?.attempts ?? 0) + 1;
        const session = newMissionSession(id, { now, onChange: changed }, attempts);
        if (!session) return false;
        const meta: ActiveMeta = {
          missionId: id,
          attemptId: `att-${id}-${now().toString(36)}`,
          startedAt: now(),
        };
        set((s) => ({
          progress: {
            ...s.progress,
            missions: {
              ...s.progress.missions,
              [id]: { best: 0, mastered: false, completed: false, ...prev, attempts },
            },
          },
        }));
        attach(session, meta, [ROOT]);
        return true;
      },

      startReview() {
        const review = pickReview(get().progress);
        if (!review) return null;
        const shifts = get().progress.reviews[review.id]?.shifts ?? 0;
        const session = newMissionSession(review.id, { now, onChange: changed }, shifts + 1);
        if (!session) return null;
        const meta: ActiveMeta = {
          missionId: review.id,
          attemptId: `att-${review.id}-${now().toString(36)}`,
          startedAt: now(),
        };
        attach(session, meta, [ROOT]);
        return review.id;
      },

      finishMission() {
        const r = get().run((s) => s.finishMission());
        const id = get().active?.missionId;
        if (!r.ok || !id) return r;
        const score = r.value;
        if (get().session?.mission?.review) {
          set((s) => ({ progress: recordReview(s.progress, id, score.total) }));
          autosave.schedule();
          return r;
        }
        set((s) => {
          const prev = s.progress.missions[id];
          return {
            progress: {
              ...s.progress,
              missions: {
                ...s.progress.missions,
                [id]: {
                  attempts: prev?.attempts ?? 1,
                  best: Math.max(prev?.best ?? 0, score.total),
                  mastered: (prev?.mastered ?? false) || score.mastered,
                  completed: true,
                },
              },
            },
          };
        });
        const { progress } = get();
        // After the first finished mission, ask the browser to keep our storage.
        if (!progress.persistRequested && deps.requestPersist) {
          set({ progress: { ...progress, persistRequested: true } });
          void deps.requestPersist().catch(() => false);
        }
        // At the end of an act, remind the player (once) to export their evidence.
        const act = missionContext(id)?.mission.act;
        const actMissions = content.missions.filter((m) => m.act === act).map((m) => m.id);
        const p = get().progress;
        if (
          act !== undefined &&
          actMissions.every((m) => p.missions[m]?.completed) &&
          !p.exportRemindedActs.includes(act)
        ) {
          set({
            exportReminder: act,
            progress: { ...p, exportRemindedActs: [...p.exportRemindedActs, act] },
          });
        }
        autosave.schedule();
        return r;
      },

      async endAttempt() {
        await autosave.flush();
        set({ session: null, active: null, saved: null, screen: 'title', toast: null });
        const save = currentSave();
        await deps.storage.writeSave(save);
      },

      tick(ms) {
        const { session, screen } = get();
        if (!session || screen !== 'game') return;
        const phase = session.phase;
        if (phase !== null && phase !== 'do' && phase !== 'verify') return;
        // The building did something by itself (a generator started): the scene must show it.
        if (session.tick(ms)) changed();
        set((s) => ({ clock: s.clock + 1 }));
      },

      dismissExportReminder() {
        set({ exportReminder: null });
      },

      async continueGame() {
        const raw = await deps.storage.loadSave();
        const save = migrate(raw);
        if (!save.active) return;
        const snap: SessionSnapshot = {
          engine: save.active.engine as unknown as SessionSnapshot['engine'],
          game: save.active.game as unknown as GameState,
        };
        const mission = missionContext(save.active.missionId);
        const site =
          content.sites.find((x) => x.id === mission?.mission.scenario.site) ?? content.sites[0]!;
        const evidence = mission ? await deps.storage.loadEvidence(save.active.attemptId) : [];
        const session = GameSession.restore(
          site,
          content.catalogue,
          snap,
          { now, onChange: changed },
          { ...(mission ? { mission } : {}), evidence },
        );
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
