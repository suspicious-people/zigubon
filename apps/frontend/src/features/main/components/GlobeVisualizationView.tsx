"use client";

import type { MutableRefObject } from "react";
import dynamic from "next/dynamic";
import type { GlobeMethods } from "react-globe.gl";
import {
  GlobeBottomGuide,
  GlobeCountrySidebar,
  GlobeHoverInfoCard,
  GlobeIssuePanelSection,
  GlobeZoomBadge,
} from "@/features/main/components/GlobeVisualizationPanels";
import { STAR_FIELD } from "@/features/main/components/globe.helpers";
import type {
  CountryFeature,
  CountryIssueData,
  IssueData,
  LabelData,
} from "@/features/main/components/globe.types";
import type {
  RelatedCountryInfo,
  RenderPolygonFeature,
} from "@/features/main/components/globeVisualization.shared";

const Globe = dynamic(() => import("react-globe.gl"), { ssr: false });

type GlobeVisualizationViewProps = {
  isLanding: boolean;
  hoverD: RenderPolygonFeature | null;
  hoverLayer: "country" | "issue" | "subIssue";
  hoverTitle: string;
  hoverSubtitle: string;
  hoverCountryTopIssue: string | null;
  globeStageRef: MutableRefObject<HTMLDivElement | null>;
  globeCanvasWidth: number;
  totalGlobeShiftPx: number;
  isLoaded: boolean;
  viewportHeight: number;
  globeRef: MutableRefObject<GlobeMethods | undefined>;
  displayPolygons: RenderPolygonFeature[];
  getPolygonCapColor: (d: object) => string;
  isCountryDetailVisible: boolean;
  getPolygonAltitude: (d: object) => number;
  onPolygonHover: (d: object | null) => void;
  onPolygonClick: (d: object) => void;
  onZoom: (pov: { lat: number; lng: number; altitude: number }) => void;
  displayLabels: LabelData[];
  renderCountryLabelElement: (d: object) => HTMLDivElement;
  isIssuePanelOpen: boolean;
  selectedCountry: CountryFeature | null;
  selectedCountryIssue: CountryIssueData | null;
  selectedIssue: IssueData | null;
  panelSelectedIssueId: string | null;
  panelSelectedSubIssueId: string | null;
  rightPanelWidthCss: string;
  panelIssueSummary: string;
  panelBackgroundKnowledge: string;
  panelPersonalizedImpact: string;
  relatedCountries: RelatedCountryInfo[];
  getLocalizedCountryName: (country: CountryFeature) => string;
  onCloseRightPanel: () => void;
  onSubIssueSelect: (subIssueId: string) => void;
  countryQuery: string;
  filteredCountries: CountryFeature[];
  countryCount: number;
  selectedCountryIso: string | null;
  hoveredCountryIso: string | null;
  isFocusTransitioning: boolean;
  onQueryChange: (query: string) => void;
  onCountryHover: (country: CountryFeature) => void;
  onCountryLeave: () => void;
  onCountryFocus: (country: CountryFeature) => void;
  zoomAltitude: number;
};

export function GlobeVisualizationView({
  isLanding,
  hoverD,
  hoverLayer,
  hoverTitle,
  hoverSubtitle,
  hoverCountryTopIssue,
  globeStageRef,
  globeCanvasWidth,
  totalGlobeShiftPx,
  isLoaded,
  viewportHeight,
  globeRef,
  displayPolygons,
  getPolygonCapColor,
  isCountryDetailVisible,
  getPolygonAltitude,
  onPolygonHover,
  onPolygonClick,
  onZoom,
  displayLabels,
  renderCountryLabelElement,
  isIssuePanelOpen,
  selectedCountry,
  selectedCountryIssue,
  selectedIssue,
  panelSelectedIssueId,
  panelSelectedSubIssueId,
  rightPanelWidthCss,
  panelIssueSummary,
  panelBackgroundKnowledge,
  panelPersonalizedImpact,
  relatedCountries,
  getLocalizedCountryName,
  onCloseRightPanel,
  onSubIssueSelect,
  countryQuery,
  filteredCountries,
  countryCount,
  selectedCountryIso,
  hoveredCountryIso,
  isFocusTransitioning,
  onQueryChange,
  onCountryHover,
  onCountryLeave,
  onCountryFocus,
  zoomAltitude,
}: GlobeVisualizationViewProps) {
  return (
    <div
      className={`relative w-full ${isLanding ? "h-full bg-transparent" : "h-screen bg-background"} overflow-hidden`}
    >
      {!isLanding && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse at center, #1a2535 0%, #0a0f18 100%)",
          }}
        />
      )}

      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {STAR_FIELD.map((star, i) => (
          <div
            key={i}
            className="absolute bg-white rounded-full"
            style={{
              left: star.left,
              top: star.top,
              opacity: star.opacity,
              width: `${star.size}px`,
              height: `${star.size}px`,
              boxShadow:
                star.size > 1
                  ? `0 0 ${star.size * 2}px ${star.size}px rgba(255, 255, 255, 0.4)`
                  : "none",
            }}
          />
        ))}
      </div>

      <GlobeHoverInfoCard
        visible={!isLanding && Boolean(hoverD)}
        kind={hoverLayer}
        title={hoverTitle}
        subtitle={hoverSubtitle}
        topIssue={hoverLayer === "country" ? hoverCountryTopIssue : null}
      />

      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          ref={globeStageRef}
          className="h-full pointer-events-auto"
          style={{
            width: `${globeCanvasWidth}px`,
            willChange: "transform",
            transition: "transform 0.85s cubic-bezier(0.22, 1, 0.36, 1)",
            transform: isLanding
              ? "translateY(45vh)"
              : `translate3d(-${totalGlobeShiftPx}px, 0, 0)`,
          }}
        >
          {!isLoaded && (
            <div className="text-foreground text-lg animate-pulse">
              Loading...
            </div>
          )}
          {isLoaded && (
            <Globe
              width={globeCanvasWidth}
              height={viewportHeight}
              ref={globeRef}
              globeImageUrl="//unpkg.com/three-globe/example/img/earth-blue-marble.jpg"
              bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
              backgroundImageUrl={
                isLanding
                  ? undefined
                  : "//unpkg.com/three-globe/example/img/night-sky.png"
              }
              backgroundColor="rgba(0,0,0,0)"
              polygonsData={displayPolygons}
              polygonCapColor={getPolygonCapColor}
              polygonSideColor={() => "rgba(60, 100, 140, 0.3)"}
              polygonStrokeColor={() =>
                isCountryDetailVisible ? "#7eb8e8" : null
              }
              polygonAltitude={getPolygonAltitude}
              onPolygonHover={onPolygonHover}
              onPolygonClick={onPolygonClick}
              onZoom={onZoom}
              polygonsTransitionDuration={200}
              htmlElementsData={displayLabels}
              htmlLat={(d) => (d as LabelData).lat}
              htmlLng={(d) => (d as LabelData).lng}
              htmlAltitude={() => 0.02}
              htmlElement={renderCountryLabelElement}
              atmosphereColor="#6fa8dc"
              atmosphereAltitude={0.2}
            />
          )}
        </div>
      </div>

      <GlobeIssuePanelSection
        isVisible={!isLanding && isIssuePanelOpen}
        selectedCountry={selectedCountry}
        selectedCountryIssue={selectedCountryIssue}
        selectedIssue={selectedIssue}
        panelSelectedIssueId={panelSelectedIssueId}
        panelSelectedSubIssueId={panelSelectedSubIssueId}
        rightPanelWidthCss={rightPanelWidthCss}
        issueSummary={panelIssueSummary}
        backgroundKnowledge={panelBackgroundKnowledge}
        personalizedImpact={panelPersonalizedImpact}
        relatedCountries={relatedCountries}
        getLocalizedCountryName={getLocalizedCountryName}
        onClose={onCloseRightPanel}
        onSubIssueSelect={onSubIssueSelect}
      />

      <GlobeCountrySidebar
        visible={!isLanding && !isIssuePanelOpen}
        countryQuery={countryQuery}
        filteredCountries={filteredCountries}
        countryCount={countryCount}
        selectedCountryIso={selectedCountryIso}
        hoveredCountryIso={hoveredCountryIso}
        isFocusTransitioning={isFocusTransitioning}
        getLocalizedCountryName={getLocalizedCountryName}
        onQueryChange={onQueryChange}
        onCountryHover={onCountryHover}
        onCountryLeave={onCountryLeave}
        onCountryFocus={onCountryFocus}
      />

      <GlobeZoomBadge
        visible={!isLanding}
        isIssuePanelOpen={isIssuePanelOpen}
        zoomAltitude={zoomAltitude}
      />

      <GlobeBottomGuide visible={!isLanding} />
    </div>
  );
}
