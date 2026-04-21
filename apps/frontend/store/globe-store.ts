export type GlobeState = {
  selectedCountryCode: string | null;
  zoom: number;
};

export const initialGlobeState: GlobeState = {
  selectedCountryCode: null,
  zoom: 1,
};
