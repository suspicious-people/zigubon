"use client"

import { useEffect, useRef, useState, useCallback, useMemo } from "react"
import dynamic from "next/dynamic"

const Globe = dynamic(() => import("react-globe.gl"), { ssr: false })

interface CountryFeature {
  type: string
  properties: {
    NAME: string
    ISO_A3: string
    POP_EST: number
  }
  geometry: {
    type: string
    coordinates: number[][][] | number[][][][]
  }
}

interface GeoJsonData {
  type: string
  features: CountryFeature[]
}

interface LabelData {
  lat: number
  lng: number
  name: string
  iso: string
}

interface StarData {
  left: string
  top: string
  opacity: number
}

interface GlobeController {
  controls: () => { autoRotate: boolean; autoRotateSpeed: number; enableZoom: boolean; enablePan?: boolean; enableRotate?: boolean }
  pointOfView: {
    (): { lat: number; lng: number; altitude: number }
    (coords: { lat: number; lng: number; altitude: number }, transitionMs?: number): void
  }
}

// 100개 주요 국가 ISO 코드
const MAJOR_COUNTRIES = new Set([
  "USA", "CHN", "JPN", "DEU", "GBR", "FRA", "IND", "ITA", "BRA", "CAN",
  "RUS", "KOR", "AUS", "ESP", "MEX", "IDN", "NLD", "SAU", "TUR", "CHE",
  "POL", "SWE", "BEL", "THA", "ARG", "NOR", "AUT", "ARE", "IRN", "NGA",
  "ISR", "ZAF", "IRL", "DNK", "SGP", "MYS", "PHL", "COL", "PAK", "CHL",
  "FIN", "BGD", "EGY", "VNM", "CZE", "PRT", "ROU", "NZL", "PER", "GRC",
  "IRQ", "DZA", "QAT", "KAZ", "HUN", "KWT", "MAR", "UKR", "ECU", "PRI",
  "AGO", "SVK", "OMN", "DOM", "KEN", "GTM", "ETH", "LUX", "BGR", "CRI",
  "URY", "TZA", "TUN", "LBN", "HRV", "LTU", "SVN", "SRB", "GHA", "PAN",
  "UZB", "LKA", "MMR", "CIV", "JOR", "PRY", "CMR", "BOL", "BHR", "NPL",
  "LBY", "EST", "LVA", "TTO", "AZE", "GEO", "ISL", "CYP", "SEN", "HND"
])
const COUNTRY_DETAIL_ZOOM_THRESHOLD = 1.15
const COUNTRY_FOCUS_ALTITUDE = 0.52
const COUNTRY_FOCUS_ALTITUDE_MIN = 0.2
const COUNTRY_FOCUS_ALTITUDE_MAX = 0.85
const HOVER_COUNTRY_COLOR = "rgba(255, 200, 100, 0.72)"
const SELECTED_COUNTRY_COLOR = "rgba(255, 120, 120, 0.72)"
const DEFAULT_COUNTRY_COLOR = "rgba(80, 140, 200, 0.25)"
const COUNTRY_NAME_KO: Record<string, string> = {
  USA: "미국",
  CHN: "중국",
  JPN: "일본",
  DEU: "독일",
  GBR: "영국",
  FRA: "프랑스",
  IND: "인도",
  ITA: "이탈리아",
  BRA: "브라질",
  CAN: "캐나다",
  RUS: "러시아",
  KOR: "대한민국",
  AUS: "호주",
  ESP: "스페인",
  MEX: "멕시코",
  IDN: "인도네시아",
  NLD: "네덜란드",
  SAU: "사우디아라비아",
  TUR: "튀르키예",
  CHE: "스위스",
  POL: "폴란드",
  SWE: "스웨덴",
  BEL: "벨기에",
  THA: "태국",
  ARG: "아르헨티나",
  NOR: "노르웨이",
  AUT: "오스트리아",
  ARE: "아랍에미리트",
  IRN: "이란",
  NGA: "나이지리아",
  ISR: "이스라엘",
  ZAF: "남아프리카공화국",
  IRL: "아일랜드",
  DNK: "덴마크",
  SGP: "싱가포르",
  MYS: "말레이시아",
  PHL: "필리핀",
  COL: "콜롬비아",
  PAK: "파키스탄",
  CHL: "칠레",
  FIN: "핀란드",
  BGD: "방글라데시",
  EGY: "이집트",
  VNM: "베트남",
  CZE: "체코",
  PRT: "포르투갈",
  ROU: "루마니아",
  NZL: "뉴질랜드",
  PER: "페루",
  GRC: "그리스",
  IRQ: "이라크",
  DZA: "알제리",
  QAT: "카타르",
  KAZ: "카자흐스탄",
  HUN: "헝가리",
  KWT: "쿠웨이트",
  MAR: "모로코",
  UKR: "우크라이나",
  ECU: "에콰도르",
  PRI: "푸에르토리코",
  AGO: "앙골라",
  SVK: "슬로바키아",
  OMN: "오만",
  DOM: "도미니카공화국",
  KEN: "케냐",
  GTM: "과테말라",
  ETH: "에티오피아",
  LUX: "룩셈부르크",
  BGR: "불가리아",
  CRI: "코스타리카",
  URY: "우루과이",
  TZA: "탄자니아",
  TUN: "튀니지",
  LBN: "레바논",
  HRV: "크로아티아",
  LTU: "리투아니아",
  SVN: "슬로베니아",
  SRB: "세르비아",
  GHA: "가나",
  PAN: "파나마",
  UZB: "우즈베키스탄",
  LKA: "스리랑카",
  MMR: "미얀마",
  CIV: "코트디부아르",
  JOR: "요르단",
  PRY: "파라과이",
  CMR: "카메룬",
  BOL: "볼리비아",
  BHR: "바레인",
  NPL: "네팔",
  LBY: "리비아",
  EST: "에스토니아",
  LVA: "라트비아",
  TTO: "트리니다드 토바고",
  AZE: "아제르바이잔",
  GEO: "조지아",
  ISL: "아이슬란드",
  CYP: "키프로스",
  SEN: "세네갈",
  HND: "온두라스"
}

interface StarData {
  left: string
  top: string
  opacity: number
  size: number
}

const createSeededStars = (count: number, seed: number): StarData[] => {
  let state = seed
  const next = () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }

  return Array.from({ length: count }, () => {
    const sizeVal = next()
    const size = sizeVal > 0.95 ? 3 : sizeVal > 0.7 ? 2 : 1
    return {
      left: `${(next() * 100).toFixed(4)}%`,
      top: `${(next() * 100).toFixed(4)}%`,
      opacity: 0.5 + next() * 0.5,
      size
    }
  })
}

const STAR_FIELD = createSeededStars(150, 20260416)

const getRingArea = (ring: number[][]): number => {
  if (ring.length < 3) return 0
  let area = 0
  for (let i = 0; i < ring.length; i += 1) {
    const current = ring[i]
    const next = ring[(i + 1) % ring.length]
    area += current[0] * next[1] - next[0] * current[1]
  }
  return Math.abs(area * 0.5)
}

const getCountryAreaScore = (feature: CountryFeature): number => {
  const coords = feature.geometry.coordinates
  if (feature.geometry.type === "Polygon") {
    const polygon = coords as number[][][]
    return polygon[0] ? getRingArea(polygon[0]) : 0
  }
  if (feature.geometry.type === "MultiPolygon") {
    const multiPolygon = coords as number[][][][]
    return multiPolygon.reduce((sum, polygon) => sum + (polygon[0] ? getRingArea(polygon[0]) : 0), 0)
  }
  return 0
}

export default function GlobeVisualization({ isLanding = false }: { isLanding?: boolean } = {}) {
  const globeEl = useRef<unknown>(null)
  const focusTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [countries, setCountries] = useState<CountryFeature[]>([])
  const [labelData, setLabelData] = useState<LabelData[]>([])
  const [hoverD, setHoverD] = useState<CountryFeature | null>(null)
  const [selectedCountry, setSelectedCountry] = useState<CountryFeature | null>(null)
  const [isLoaded, setIsLoaded] = useState(false)
  const [zoomAltitude, setZoomAltitude] = useState(2.0)
  const [countryQuery, setCountryQuery] = useState("")
  const [isFocusTransitioning, setIsFocusTransitioning] = useState(false)
  const getLocalizedCountryName = useCallback((country: CountryFeature) => {
    return COUNTRY_NAME_KO[country.properties.ISO_A3] ?? country.properties.NAME
  }, [])

  // 폴리곤 중심점 계산 (라벨 위치용)
  const getPolygonCenter = (feature: CountryFeature): { lat: number; lng: number } => {
    const coords = feature.geometry.coordinates
    let allPoints: number[][] = []

    if (feature.geometry.type === "Polygon") {
      allPoints = (coords as number[][][])[0]
    } else if (feature.geometry.type === "MultiPolygon") {
      let maxLen = 0
      let biggestRing: number[][] = []
      for (const polygon of coords as number[][][][]) {
        if (polygon[0] && polygon[0].length > maxLen) {
          maxLen = polygon[0].length
          biggestRing = polygon[0]
        }
      }
      allPoints = biggestRing
    }

    if (allPoints.length === 0) return { lat: 0, lng: 0 }

    let sumLng = 0
    let sumLat = 0
    for (const point of allPoints) {
      sumLng += point[0]
      sumLat += point[1]
    }
    return {
      lng: sumLng / allPoints.length,
      lat: sumLat / allPoints.length
    }
  }

  // GeoJSON 데이터 로드
  useEffect(() => {
    fetch("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson")
      .then(res => res.json())
      .then((data: GeoJsonData) => {
        const filtered = data.features.filter(f =>
          MAJOR_COUNTRIES.has(f.properties.ISO_A3)
        )
        setCountries(filtered)

        // 라벨 데이터 생성
        const labels = filtered.map(country => {
          const center = getPolygonCenter(country)
          return {
            lat: center.lat,
            lng: center.lng,
            name: getLocalizedCountryName(country),
            iso: country.properties.ISO_A3
          }
        })
        setLabelData(labels)
        setIsLoaded(true)
      })
  }, [getLocalizedCountryName])

  // 지구본 초기 설정
  useEffect(() => {
    if (!isLoaded) return;

    // next/dynamic으로 인해 ref 할당이 useEffect 이후에 완료될 수 있으므로 polling 적용
    const interval = setInterval(() => {
      const globe = globeEl.current as GlobeController;
      if (globe && globe.controls && globe.controls()) {
        globe.controls().autoRotate = true;
        globe.controls().autoRotateSpeed = isLanding ? 2.5 : 0.4;
        
        // 랜딩 페이지일 경우 스크롤/드래그 완전히 차단 (이중 안전장치)
        globe.controls().enableZoom = !isLanding;
        if (isLanding) {
          globe.controls().enablePan = false;
          globe.controls().enableRotate = false;
        } else {
          globe.controls().enablePan = true;
          globe.controls().enableRotate = true;
        }

        globe.pointOfView({ lat: 25, lng: 0, altitude: 2.0 });
        setZoomAltitude(globe.pointOfView().altitude);
        
        clearInterval(interval);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [isLoaded, isLanding])

  useEffect(() => {
    return () => {
      if (focusTransitionTimerRef.current) {
        clearTimeout(focusTransitionTimerRef.current)
      }
    }
  }, [])

  const getPolygonCapColor = useCallback(
    (d: object) => {
      const feature = d as CountryFeature
      const iso = feature.properties.ISO_A3
      const isHovered = hoverD?.properties.ISO_A3 === iso
      const isSelected = selectedCountry?.properties.ISO_A3 === iso

      if (isHovered) return HOVER_COUNTRY_COLOR
      if (isSelected) return SELECTED_COUNTRY_COLOR
      return DEFAULT_COUNTRY_COLOR
    },
    [hoverD, selectedCountry]
  )

  const getPolygonAltitude = useCallback(
    (d: object) => {
      const feature = d as CountryFeature
      const iso = feature.properties.ISO_A3
      const isHovered = hoverD?.properties.ISO_A3 === iso
      const isSelected = selectedCountry?.properties.ISO_A3 === iso

      if (isHovered) return 0.03
      if (isSelected) return 0.02
      return 0.006
    },
    [hoverD, selectedCountry]
  )

  const handlePolygonHover = useCallback((d: object | null) => {
    if (isFocusTransitioning) return
    setHoverD(d as CountryFeature | null)
  }, [isFocusTransitioning])

  const handleZoom = useCallback((pov: { lat: number; lng: number; altitude: number }) => {
    setZoomAltitude(pov.altitude)
  }, [])

  const isCountryDetailVisible = zoomAltitude <= COUNTRY_DETAIL_ZOOM_THRESHOLD
  const countryAreaStats = useMemo(() => {
    const areaByIso = new Map<string, number>()
    const logAreas: number[] = []

    for (const country of countries) {
      const areaScore = getCountryAreaScore(country)
      areaByIso.set(country.properties.ISO_A3, areaScore)
      logAreas.push(Math.log10(areaScore + 1))
    }

    if (logAreas.length === 0) {
      return { areaByIso, minLogArea: 0, maxLogArea: 0 }
    }

    return {
      areaByIso,
      minLogArea: Math.min(...logAreas),
      maxLogArea: Math.max(...logAreas)
    }
  }, [countries])

  const getCountryFocusAltitude = useCallback((country: CountryFeature) => {
    const areaScore = countryAreaStats.areaByIso.get(country.properties.ISO_A3) ?? 0
    const scoreLog = Math.log10(areaScore + 1)
    const range = countryAreaStats.maxLogArea - countryAreaStats.minLogArea

    if (range <= 0) return COUNTRY_FOCUS_ALTITUDE

    const normalized = (scoreLog - countryAreaStats.minLogArea) / range
    return COUNTRY_FOCUS_ALTITUDE_MIN + normalized * (COUNTRY_FOCUS_ALTITUDE_MAX - COUNTRY_FOCUS_ALTITUDE_MIN)
  }, [countryAreaStats])

  const createCountryLabelElement = useCallback((d: object) => {
    const label = d as LabelData
    const el = document.createElement("div")
    el.textContent = label.name
    el.style.color = "rgba(255, 255, 255, 0.95)"
    el.style.fontSize = "10px"
    el.style.fontWeight = "600"
    el.style.whiteSpace = "nowrap"
    el.style.pointerEvents = "none"
    el.style.textShadow = "0 1px 3px rgba(0, 0, 0, 0.65)"
    el.style.zIndex = "1"
    return el
  }, [])

  const focusOnCountry = useCallback((country: CountryFeature) => {
    setSelectedCountry(country)
    setHoverD(null)
    setIsFocusTransitioning(true)

    if (!globeEl.current) {
      setIsFocusTransitioning(false)
      return
    }

    const globe = globeEl.current as GlobeController
    const targetLabel = labelData.find((label) => label.iso === country.properties.ISO_A3)
    const targetCenter = targetLabel ?? getPolygonCenter(country)
    const targetAltitude = getCountryFocusAltitude(country)

    globe.controls().autoRotate = false
    globe.pointOfView(
      {
        lat: targetCenter.lat,
        lng: targetCenter.lng,
        altitude: targetAltitude
      },
      900
    )

    if (focusTransitionTimerRef.current) {
      clearTimeout(focusTransitionTimerRef.current)
    }
    focusTransitionTimerRef.current = setTimeout(() => {
      setIsFocusTransitioning(false)
      focusTransitionTimerRef.current = null
    }, 1000)
  }, [getCountryFocusAltitude, labelData])

  const handlePolygonClick = useCallback((d: object) => {
    focusOnCountry(d as CountryFeature)
  }, [focusOnCountry])

  const sortedCountries = useMemo(
    () => [...countries].sort((a, b) => getLocalizedCountryName(a).localeCompare(getLocalizedCountryName(b), "ko")),
    [countries, getLocalizedCountryName]
  )
  const filteredCountries = useMemo(() => {
    const query = countryQuery.trim().toLowerCase()
    if (!query) return sortedCountries
    return sortedCountries.filter((country) =>
      getLocalizedCountryName(country).toLowerCase().includes(query) ||
      country.properties.NAME.toLowerCase().includes(query) ||
      country.properties.ISO_A3.toLowerCase().includes(query)
    )
  }, [countryQuery, getLocalizedCountryName, sortedCountries])

  return (
    <div className={`relative w-full ${isLanding ? 'h-full bg-transparent' : 'h-screen bg-background'} overflow-hidden`}>
      {/* 배경 */}
      {!isLanding && (
        <div 
          className="absolute inset-0 pointer-events-none"
          style={{
            background: "radial-gradient(ellipse at center, #1a2535 0%, #0a0f18 100%)"
          }}
        />
      )}

      {/* 별 효과 */}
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
              boxShadow: star.size > 1 ? `0 0 ${star.size * 2}px ${star.size}px rgba(255, 255, 255, 0.4)` : 'none',
            }}
          />
        ))}
      </div>

      {/* 헤더 */}
      {!isLanding && (
        <div className="absolute top-0 left-0 right-0 z-10 p-6 lg:p-10">
          <h1 className="text-3xl lg:text-4xl font-bold text-foreground tracking-tight">
            World Globe
          </h1>
          <p className="text-muted-foreground mt-2 text-sm">
            {countries.length}개 주요 국가 표시
          </p>
        </div>
      )}

      {/* 호버된 국가 정보 */}
      {(!isLanding && hoverD) && (
        <div className="absolute top-24 lg:top-28 left-6 lg:left-10 z-10 bg-card/90 backdrop-blur-sm border border-border rounded-xl p-4 shadow-2xl">
          <div className="text-primary font-bold text-xl">
            {getLocalizedCountryName(hoverD)}
          </div>
          <div className="text-muted-foreground text-sm mt-1">
            ISO: {hoverD.properties.ISO_A3}
          </div>
        </div>
      )}

      {/* 지구본 */}
      <div className="absolute inset-0 z-0 flex items-center justify-center">
        {!isLoaded && (
          <div className="text-foreground text-lg animate-pulse">
            Loading...
          </div>
        )}
        {isLoaded && (
          <Globe
            ref={globeEl}
            globeImageUrl="//unpkg.com/three-globe/example/img/earth-blue-marble.jpg"
            bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
            backgroundImageUrl={isLanding ? undefined : "//unpkg.com/three-globe/example/img/night-sky.png"}
            backgroundColor="rgba(0,0,0,0)"
            
            // 국가 폴리곤
            polygonsData={countries}
            polygonGeoJsonGeometry={(d) => (d as CountryFeature).geometry}
            polygonCapColor={getPolygonCapColor}
            polygonSideColor={() => "rgba(60, 100, 140, 0.3)"}
            polygonStrokeColor={() => (isCountryDetailVisible ? "#7eb8e8" : null)}
            polygonAltitude={getPolygonAltitude}
            onPolygonHover={handlePolygonHover}
            onPolygonClick={handlePolygonClick}
            onZoom={handleZoom}
            polygonsTransitionDuration={200}

            // 국가 라벨 (DOM 기반으로 한글 깨짐 방지)
            htmlElementsData={isCountryDetailVisible ? labelData : []}
            htmlLat={(d) => (d as LabelData).lat}
            htmlLng={(d) => (d as LabelData).lng}
            htmlAltitude={() => 0.012}
            htmlElement={createCountryLabelElement}

            // 대기 효과
            atmosphereColor="#6fa8dc"
            atmosphereAltitude={0.2}
          />
        )}
      </div>

      {/* 국가 목록 사이드바 */}
      {!isLanding && (
        <div className="absolute right-0 top-0 bottom-0 z-40 w-56 bg-card/70 backdrop-blur-md border-l border-border overflow-hidden hidden lg:flex lg:flex-col">
          <div className="p-4 border-b border-border">
            <h2 className="text-foreground font-semibold">Countries</h2>
            <p className="text-muted-foreground text-xs mt-1">{filteredCountries.length} / {countries.length} nations</p>
          </div>
          <div className="px-3 py-3 border-b border-border">
            <input
              type="text"
              value={countryQuery}
              onChange={(e) => setCountryQuery(e.target.value)}
              placeholder="Search country / ISO"
              className="w-full rounded-md border border-border bg-background/80 px-2 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
          <div className="overflow-y-auto flex-1 p-2">
            {filteredCountries.length === 0 ? (
              <div className="px-3 py-4 text-xs text-muted-foreground">검색 결과가 없습니다.</div>
            ) : (
              filteredCountries.map((country) => (
                <div
                  key={country.properties.ISO_A3}
                  className={`px-3 py-2 text-sm rounded-lg cursor-pointer transition-all ${
                    selectedCountry?.properties.ISO_A3 === country.properties.ISO_A3
                      ? "bg-primary/20 text-primary font-medium"
                      : hoverD?.properties.ISO_A3 === country.properties.ISO_A3
                        ? "bg-secondary/70 text-foreground"
                        : "text-foreground/70 hover:bg-secondary hover:text-foreground"
                  }`}
                  onMouseEnter={() => {
                    if (isFocusTransitioning) return
                    setHoverD(country)
                  }}
                  onMouseLeave={() => {
                    if (isFocusTransitioning) return
                    setHoverD(null)
                  }}
                  onClick={() => focusOnCountry(country)}
                >
                  {getLocalizedCountryName(country)}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 확대 수치 표시 */}
      {!isLanding && (
        <div className="absolute right-4 lg:right-60 bottom-6 z-20 bg-card/80 border border-border rounded-xl px-4 py-3 backdrop-blur-md">
          <p className="text-muted-foreground text-xs">Zoom (altitude)</p>
          <p className="text-foreground text-lg font-semibold leading-tight">
            {zoomAltitude.toFixed(2)}
          </p>
          <p className="text-[11px] mt-1 text-muted-foreground">
            {isCountryDetailVisible ? "나라 이름/경계선 표시 중" : "1.15 이하에서 나라 이름/경계선 표시"}
          </p>
        </div>
      )}

      {/* 하단 안내 */}
      {!isLanding && (
        <div className="absolute bottom-6 left-6 lg:left-10 z-10">
          <p className="text-muted-foreground text-xs lg:text-sm">
            드래그하여 회전 | 스크롤로 확대/축소 | 국가 hover/클릭으로 정보 확인
          </p>
        </div>
      )}
    </div>
  )
}
