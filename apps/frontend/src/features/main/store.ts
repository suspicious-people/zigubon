import { create } from "zustand";
import type { MainViewMode } from "@/features/main/types";

type MainUiState = {
  viewMode: MainViewMode;
  setViewMode: (viewMode: MainViewMode) => void;
};

export const useMainUiStore = create<MainUiState>((set) => ({
  viewMode: "globe",
  setViewMode: (viewMode) => set({ viewMode }),
}));
