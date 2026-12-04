import type { KitSettings } from "@agentic-ui/kit-settings";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { KITS } from "../kits.ts";
import { newId } from "../lib/new-id.ts";
import { originalOf, SCRATCH_ID } from "./buffers.ts";
import { kitById } from "./kit.ts";

export interface MockRule {
  readonly id: string;
  readonly event: string;
  /** Reply messages as JSON text (edited in place). */
  readonly messages: string;
  readonly enabled: boolean;
}

/** What the workspace keeps per kit: its buffers (in memory only), the active one, and its mock rules. */
interface KitWorkspace {
  /** The text of every buffer opened since the page loaded, by id (a demo id, or `SCRATCH_ID`). */
  readonly buffers: Readonly<Record<string, string>>;
  readonly activeId: string;
  readonly mockRules: readonly MockRule[];
}

interface WorkspaceState extends KitWorkspace {
  /** Id of the kit the whole playground shows (the first kit of the config by default). */
  readonly kit: string;
  readonly otherKits: Readonly<Record<string, KitWorkspace>>;
  readonly deviceId: string;
  readonly landscape: boolean;
  readonly fitToPane: boolean;
  setKit(kit: string): void;
  setSource(source: string): void;
  open(id: string): void;
  reset(id: string): void;
  setDevice(deviceId: string): void;
  toggleLandscape(): void;
  toggleFit(): void;
  addRule(rule?: Partial<MockRule>): void;
  updateRule(id: string, patch: Partial<MockRule>): void;
  deleteRule(id: string): void;
  loadPresets(): void;
  resetAll(): void;
}

const format = (messages: readonly unknown[]) => JSON.stringify(messages, null, 2);

/** What localStorage keeps: the settings and mock rules; never an editor text (buffers live in memory only). */
interface PersistedWorkspace {
  readonly kit: string;
  readonly otherKits: Readonly<Record<string, { readonly mockRules: readonly MockRule[] }>>;
  readonly deviceId: string;
  readonly landscape: boolean;
  readonly fitToPane: boolean;
  readonly mockRules: readonly MockRule[];
}

/** The one localStorage key for all persisted playground settings (zustand persist). */
export const STORAGE_KEY = "agentic-ui-playground";

/**
 * The kit to paint on first load, read straight from the persisted store before React renders
 * (main.tsx, so there is no dark flash): the stored kit when the config has it, else the first.
 */
export function readPersistedKit(): string {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return KITS[0].id;
    const parsed = JSON.parse(raw) as { state?: { kit?: unknown } };
    return kitById(typeof parsed.state?.kit === "string" ? parsed.state.kit : undefined).id;
  } catch {
    return KITS[0].id;
  }
}

const presetRules = (kit: KitSettings): MockRule[] =>
  kit.mockRules.map((preset) => ({
    id: preset.id,
    event: preset.event,
    messages: format(preset.messages),
    enabled: true,
  }));

const freshWorkspace = (kit: KitSettings): KitWorkspace => ({
  buffers: { [SCRATCH_ID]: "" },
  activeId: SCRATCH_ID,
  mockRules: presetRules(kit),
});

const workspaceOf = ({ buffers, activeId, mockRules }: KitWorkspace): KitWorkspace => ({
  buffers,
  activeId,
  mockRules,
});

const initial = {
  kit: KITS[0].id,
  otherKits: {},
  ...freshWorkspace(KITS[0]),
  deviceId: "iphone-15",
  landscape: false,
  fitToPane: true,
};

/** Workspace state: buffers and active buffer in memory (PG-15); device, panel state and mock rules persisted per kit. */
export const useWorkspace = create<WorkspaceState>()(
  persist(
    (set) => ({
      ...initial,
      setKit: (kit) =>
        set((state) =>
          kit === state.kit
            ? state
            : {
                kit,
                otherKits: { ...state.otherKits, [state.kit]: workspaceOf(state) },
                ...(state.otherKits[kit] ?? freshWorkspace(kitById(kit))),
              },
        ),
      setSource: (source) =>
        set((state) => ({ buffers: { ...state.buffers, [state.activeId]: source } })),
      open: (id) =>
        set((state) => ({
          activeId: id,
          buffers: {
            ...state.buffers,
            [id]: state.buffers[id] ?? originalOf(kitById(state.kit), id),
          },
        })),
      reset: (id) =>
        set((state) => ({
          buffers: { ...state.buffers, [id]: originalOf(kitById(state.kit), id) },
        })),
      setDevice: (deviceId) => set({ deviceId }),
      toggleLandscape: () => set((state) => ({ landscape: !state.landscape })),
      toggleFit: () => set((state) => ({ fitToPane: !state.fitToPane })),
      addRule: (rule) =>
        set((state) => ({
          mockRules: [
            ...state.mockRules,
            { id: newId(), event: "", messages: "[]", enabled: true, ...rule },
          ],
        })),
      updateRule: (id, patch) =>
        set((state) => ({
          mockRules: state.mockRules.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)),
        })),
      deleteRule: (id) =>
        set((state) => ({ mockRules: state.mockRules.filter((rule) => rule.id !== id) })),
      loadPresets: () =>
        set((state) => {
          const presets = presetRules(kitById(state.kit));
          return {
            mockRules: [
              ...state.mockRules.filter((rule) => !presets.some((preset) => preset.id === rule.id)),
              ...presets,
            ],
          };
        }),
      resetAll: () =>
        set((state) => ({
          ...initial,
          kit: state.kit,
          ...freshWorkspace(kitById(state.kit)),
        })),
    }),
    {
      name: STORAGE_KEY,
      // Version 2: no editor text in storage. Loading an older version writes the state back without it.
      version: 2,
      migrate: (persisted) => persisted,
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<PersistedWorkspace>;
        const kit = kitById(stored.kit);
        const rulesOf = (id: string, rules: readonly MockRule[] | undefined) => ({
          ...freshWorkspace(kitById(id)),
          ...(rules === undefined ? {} : { mockRules: rules }),
        });
        return {
          ...current,
          ...rulesOf(kit.id, stored.mockRules),
          kit: kit.id,
          otherKits: Object.fromEntries(
            Object.entries(stored.otherKits ?? {}).map(([id, { mockRules }]) => [
              id,
              rulesOf(id, mockRules),
            ]),
          ),
          deviceId: stored.deviceId ?? current.deviceId,
          landscape: stored.landscape ?? current.landscape,
          fitToPane: stored.fitToPane ?? current.fitToPane,
        };
      },
      partialize: ({
        kit,
        otherKits,
        deviceId,
        landscape,
        fitToPane,
        mockRules,
      }): PersistedWorkspace => ({
        kit,
        otherKits: Object.fromEntries(
          Object.entries(otherKits).map(([id, { mockRules }]) => [id, { mockRules }]),
        ),
        deviceId,
        landscape,
        fitToPane,
        mockRules,
      }),
    },
  ),
);
