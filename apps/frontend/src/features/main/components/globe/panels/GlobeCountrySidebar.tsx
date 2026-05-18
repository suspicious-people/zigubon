import { Search, MapPinned, Flag } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/action/button";
import { Input } from "@/components/ui/form/input";
import type {
  CountryFeature,
  PlaceSearchResult,
} from "@/features/main/components/globe/lib/globe.types";

type GlobeCountrySidebarProps = {
  visible: boolean;
  countryQuery: string;
  filteredCountries: CountryFeature[];
  placeQuery: string;
  placeResults: PlaceSearchResult[];
  selectedPlaceId: string | null;
  isPlaceSearching: boolean;
  placeSearchError: string | null;
  selectedCountryIso: string | null;
  hoveredCountryIso: string | null;
  isFocusTransitioning: boolean;
  getLocalizedCountryName: (country: CountryFeature) => string;
  onQueryChange: (query: string) => void;
  onPlaceQueryChange: (query: string) => void;
  onPlaceSearch: () => void;
  onPlaceFocus: (place: PlaceSearchResult) => void;
  onCountryHover: (country: CountryFeature) => void;
  onCountryLeave: () => void;
  onCountryFocus: (country: CountryFeature) => void;
};

function SearchModeArrowIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      focusable="false"
      viewBox="0 0 32 22"
    >
      <path
        d="M5 8h16.6L18.2 3.8M27 14H10.4l3.4 4.2"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.8"
      />
    </svg>
  );
}

export function GlobeCountrySidebar({
  visible,
  countryQuery,
  filteredCountries,
  placeQuery,
  placeResults,
  selectedPlaceId,
  isPlaceSearching,
  placeSearchError,
  selectedCountryIso,
  hoveredCountryIso,
  isFocusTransitioning,
  getLocalizedCountryName,
  onQueryChange,
  onPlaceQueryChange,
  onPlaceSearch,
  onPlaceFocus,
  onCountryHover,
  onCountryLeave,
  onCountryFocus,
}: GlobeCountrySidebarProps) {
  const [searchMode, setSearchMode] = useState<"country" | "place">("country");
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const placeListContainerRef = useRef<HTMLDivElement | null>(null);
  const countryButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const placeButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const isCountryMode = searchMode === "country";
  const activeQuery = isCountryMode ? countryQuery : placeQuery;
  const ActiveSearchIcon = isCountryMode ? Flag : MapPinned;
  const SwitchSearchIcon = isCountryMode ? MapPinned : Flag;
  const activeSearchLabel = isCountryMode ? "\uAD6D\uAC00" : "\uC7A5\uC18C";
  const switchSearchLabel = isCountryMode ? "\uC7A5\uC18C" : "\uAD6D\uAC00";
  const placeholder = isCountryMode
    ? "\uAD6D\uAC00\uBA85 \uAC80\uC0C9"
    : "\uB3C4\uC2DC, \uC7A5\uC18C\uBA85 \uAC80\uC0C9";
  const panelChannelMask =
    "radial-gradient(188px 276px at -96px 50%, transparent 0 88px, rgba(0,0,0,0.16) 104px, rgba(0,0,0,0.76) 124px, black 142px)";
  const panelVerticalFadeMask =
    "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.82) 4%, black 10%, black 86%, rgba(0,0,0,0.72) 93%, transparent 100%)";

  const scrollCountryIntoTop = (iso: string) => {
    const container = listContainerRef.current;
    const target = countryButtonRefs.current.get(iso);
    if (!container || !target) return;

    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const nextScrollTop =
      container.scrollTop + (targetRect.top - containerRect.top);

    container.scrollTo({
      top: Math.max(0, nextScrollTop),
      behavior: "smooth",
    });
  };

  const scrollPlaceIntoTop = (placeId: string) => {
    const container = placeListContainerRef.current;
    const target = placeButtonRefs.current.get(placeId);
    if (!container || !target) return;

    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const nextScrollTop =
      container.scrollTop + (targetRect.top - containerRect.top);

    container.scrollTo({
      top: Math.max(0, nextScrollTop),
      behavior: "smooth",
    });
  };

  const handleCountrySearchSubmit = () => {
    if (!countryQuery.trim()) return;
    const firstMatchedCountry = filteredCountries[0];
    if (!firstMatchedCountry) return;
    onCountryFocus(firstMatchedCountry);
  };

  const handleSearchModeSwitch = () => {
    setSearchMode(isCountryMode ? "place" : "country");
  };

  useEffect(() => {
    if (!selectedCountryIso) return;
    const frameId = window.requestAnimationFrame(() => {
      scrollCountryIntoTop(selectedCountryIso);
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [filteredCountries, selectedCountryIso]);

  useEffect(() => {
    if (!selectedPlaceId) return;
    const frameId = window.requestAnimationFrame(() => {
      scrollPlaceIntoTop(selectedPlaceId);
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [placeResults, selectedPlaceId]);

  if (!visible) return null;

  return (
    <div
      className="pointer-events-auto absolute bottom-10 right-2 top-[53%] z-30 hidden w-[clamp(189px,14vw,209px)] translate-y-[2vh] overflow-hidden rounded-[1.75rem] bg-black/12 shadow-[0_20px_44px_rgba(2,8,20,0.14)] backdrop-blur-xl lg:flex"
      style={{
        WebkitMaskImage: panelVerticalFadeMask,
        maskImage: panelVerticalFadeMask,
      }}
    >
      <aside className="relative flex h-full w-full flex-col overflow-hidden bg-transparent">
        <div className="relative z-10 rounded-t-[1.75rem] px-3 pt-3 pb-2">
          <div className="mx-auto mb-4 flex w-[92%] items-center justify-start gap-4 text-cyan-50">
            <div className="flex min-w-0 items-center gap-1">
              <ActiveSearchIcon className="h-[18px] w-[18px] shrink-0 text-cyan-200" />
              <h2 className="truncate text-lg font-extrabold leading-none text-cyan-50/88 drop-shadow-[0_0_10px_rgba(207,250,254,0.18)]">
                {activeSearchLabel}
              </h2>
            </div>
            <div className="flex items-center gap-0.5">
              <SearchModeArrowIcon className="mt-1 h-3 w-4 shrink-0 text-cyan-50/34" />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleSearchModeSwitch}
                aria-label={`Switch to ${switchSearchLabel}`}
                title={`Switch to ${switchSearchLabel}`}
                className="h-8 w-8 rounded-full bg-transparent p-0 text-cyan-50/88 shadow-none hover:bg-white/8 hover:text-cyan-50"
              >
                <SwitchSearchIcon className="h-[18px] w-[18px]" />
              </Button>
            </div>
          </div>

          <div className="mx-auto w-full overflow-visible opacity-100">
            <div className="space-y-1">
              <div className="mx-auto flex w-[92%] items-center gap-2 rounded-full border border-white/12 bg-black/20 px-3">
                <Search
                  className={`h-4 w-4 shrink-0 text-cyan-50/55 ${
                    !isCountryMode && isPlaceSearching
                      ? "animate-pulse text-cyan-100"
                      : ""
                  }`}
                />
                <Input
                  type="text"
                  value={activeQuery}
                  onChange={(e) => {
                    if (isCountryMode) {
                      onQueryChange(e.target.value);
                      return;
                    }
                    onPlaceQueryChange(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    if (isCountryMode) {
                      handleCountrySearchSubmit();
                      return;
                    }
                    onPlaceSearch();
                  }}
                  placeholder={placeholder}
                  className="h-10 rounded-none border-0 bg-transparent px-0 py-0 text-sm text-cyan-50 shadow-none backdrop-blur-none placeholder:text-cyan-100/32 focus-visible:ring-0"
                />
              </div>

              {!isCountryMode && placeSearchError && (
                <p className="text-[10px] leading-tight text-rose-200/85">
                  {placeSearchError}
                </p>
              )}

              {!isCountryMode && placeResults.length > 0 && (
                <div
                  ref={placeListContainerRef}
                  className="mx-auto max-h-40 w-full space-y-1.5 overflow-y-auto pb-2 pt-1 pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  style={{ msOverflowStyle: "none" }}
                >
                  {placeResults.map((place) => {
                    const isSelected = selectedPlaceId === place.id;
                    return (
                      <Button
                        key={place.id}
                        ref={(node) => {
                          if (node) {
                            placeButtonRefs.current.set(place.id, node);
                            return;
                          }
                          placeButtonRefs.current.delete(place.id);
                        }}
                        type="button"
                        onClick={() => onPlaceFocus(place)}
                        variant="ghost"
                        size="sm"
                        className={`mb-1 h-12 w-full rounded-[0.95rem] px-3 py-0 text-left transition-all duration-200 ${
                          isSelected
                            ? "justify-start bg-cyan-300/18 text-cyan-50 shadow-[0_0_22px_rgba(56,189,248,0.18)] hover:bg-cyan-300/20"
                            : "justify-start text-cyan-50/58 hover:bg-white/[0.06] hover:text-cyan-50/88"
                        }`}
                        title={place.address}
                      >
                        <div className="flex w-full min-w-0 items-center justify-start">
                          <div className="min-w-0 text-left">
                            <p className="truncate text-base font-semibold leading-tight">
                              {place.name}
                            </p>
                            <p className="truncate text-[10px] leading-tight text-cyan-100/38">
                              {place.address}
                            </p>
                          </div>
                        </div>
                      </Button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {isCountryMode ? (
          <div className="relative z-10 min-h-0 flex-1 overflow-hidden rounded-b-[1.75rem] px-3 pb-3 pt-0">
            <div
              className="relative h-full w-full"
              style={{
                WebkitMaskImage: panelChannelMask,
                maskImage: panelChannelMask,
              }}
            >
              {filteredCountries.length === 0 ? (
                <div className="px-4 py-6 text-xs text-cyan-100/45">
                  {"\uAC80\uC0C9 \uACB0\uACFC\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4."}
                </div>
              ) : (
                <div
                  ref={listContainerRef}
                  className={`mx-auto h-full w-full overflow-y-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${"pt-0 pb-[34%]"}`}
                  style={{
                    msOverflowStyle: "none",
                  }}
                >
                  {filteredCountries.map((country) => {
                    const iso = country.properties.ISO_A3;
                    const isSelected = selectedCountryIso === iso;
                    const isHoveredCountry = hoveredCountryIso === iso;

                    return (
                      <Button
                        key={iso}
                        ref={(node) => {
                          if (node) {
                            countryButtonRefs.current.set(iso, node);
                            return;
                          }
                          countryButtonRefs.current.delete(iso);
                        }}
                        type="button"
                        variant="ghost"
                        size="sm"
                        className={`mb-1 h-12 w-full rounded-[0.95rem] px-3 py-0 text-right transition-all duration-200 ${
                          isSelected
                            ? "justify-end bg-cyan-300/18 text-cyan-50 shadow-[0_0_22px_rgba(56,189,248,0.18)] hover:bg-cyan-300/20"
                            : isHoveredCountry
                              ? "justify-end bg-white/[0.1] text-cyan-50"
                              : "justify-end text-cyan-50/58 hover:bg-white/[0.06] hover:text-cyan-50/88"
                        }`}
                        onMouseEnter={() => {
                          if (isFocusTransitioning) return;
                          onCountryHover(country);
                        }}
                        onMouseLeave={() => {
                          if (isFocusTransitioning) return;
                          onCountryLeave();
                        }}
                        onClick={() => onCountryFocus(country)}
                      >
                        <div className="flex w-full min-w-0 flex-row-reverse items-center justify-start gap-2">
                          <span
                            className={`h-1.5 w-1.5 rounded-full transition-all ${
                              isSelected
                                ? "bg-cyan-200 shadow-[0_0_10px_rgba(165,243,252,0.8)]"
                                : isHoveredCountry
                                  ? "bg-cyan-200/70"
                                  : "bg-cyan-100/20"
                            }`}
                          />
                          <p className="truncate text-right text-sm font-semibold leading-tight">
                            {getLocalizedCountryName(country)}
                          </p>
                        </div>
                      </Button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
