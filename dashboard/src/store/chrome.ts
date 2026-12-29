import { create } from "zustand";

/** Shared dashboard chrome state for the phone app bar and tab bar. */
export const useChromeStore = create<{
  /** Pages with a role-dependent back link (`FormPageHeader`) publish it here. */
  backTo: string | null;
  setBackTo: (backTo: string | null) => void;
  /** Unread counters loaded once in `AppSidebar`. */
  supportUnread: number;
  chatUnread: number;
  setUnread: (counts: { supportUnread: number; chatUnread: number }) => void;
}>((set) => ({
  backTo: null,
  setBackTo: (backTo) => set({ backTo }),
  supportUnread: 0,
  chatUnread: 0,
  setUnread: (counts) => set(counts),
}));
