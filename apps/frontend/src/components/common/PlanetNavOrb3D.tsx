"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { loadOrbTexture } from "@/components/common/orb3dTexture";
import { cn } from "@/lib/utils";

export type PlanetNavOrbKey = "mars" | "venus" | "saturn" | "jupiter";

type PlanetNavOrb3DProps = {
  active?: boolean;
  className?: string;
  planet: PlanetNavOrbKey;
  ringTextureSrc?: string;
  textureSrc: string;
  visible?: boolean;
};

type PlanetRenderConfig = {
  axisTiltDeg: number;
  bumpScale: number;
  cameraZ: number;
  fallbackColor: string;
  initialRotationY?: number;
  radius: number;
  ringInnerRadius?: number;
  ringOpacity?: number;
  ringOuterRadius?: number;
  ringSpinSpeed?: number;
  roughness: number;
  spinSpeed: number;
};

const PLANET_RENDER_CONFIG: Record<PlanetNavOrbKey, PlanetRenderConfig> = {
  mars: {
    axisTiltDeg: 25.19,
    bumpScale: 0.036,
    cameraZ: 4.15,
    fallbackColor: "#b86d52",
    initialRotationY: 0.42,
    radius: 1,
    roughness: 0.78,
    spinSpeed: 0.0072,
  },
  venus: {
    axisTiltDeg: 177.36,
    bumpScale: 0.026,
    cameraZ: 4.05,
    fallbackColor: "#d7b37a",
    initialRotationY: 1.15,
    radius: 1,
    roughness: 0.8,
    spinSpeed: -0.0034,
  },
  saturn: {
    axisTiltDeg: 26.73,
    bumpScale: 0.018,
    cameraZ: 5.05,
    fallbackColor: "#d8bd8a",
    initialRotationY: 0.28,
    radius: 0.82,
    ringInnerRadius: 0.96,
    ringOpacity: 1,
    ringOuterRadius: 1.96,
    ringSpinSpeed: 0.0015,
    roughness: 0.82,
    spinSpeed: 0.0062,
  },
  jupiter: {
    axisTiltDeg: 3.13,
    bumpScale: 0.014,
    cameraZ: 4.35,
    fallbackColor: "#c99c74",
    initialRotationY: 0.18,
    radius: 1.04,
    roughness: 0.76,
    spinSpeed: 0.0105,
  },
};

const ORB_FRAME_INTERVAL_MS = 1000 / 24;
const ORB_MAX_TEXTURE_WIDTH = 1024;
const ORB_PIXEL_RATIO = 1.25;

function toRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

function remapRingTextureUvs(
  geometry: THREE.RingGeometry,
  innerRadius: number,
  outerRadius: number,
) {
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const radiusRange = outerRadius - innerRadius;

  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const radius = Math.sqrt(x * x + y * y);
    const textureX = Math.min(
      1,
      Math.max(0, (radius - innerRadius) / radiusRange),
    );

    uv.setXY(index, textureX, 0.5);
  }

  uv.needsUpdate = true;
}

export function PlanetNavOrb3D({
  active = false,
  className,
  planet,
  ringTextureSrc,
  textureSrc,
  visible = true,
}: PlanetNavOrb3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const visibleRef = useRef(visible);

  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const config = PLANET_RENDER_CONFIG[planet];

    if (!canvas) {
      return undefined;
    }

    let disposed = false;
    let frameId = 0;
    let planetMesh: THREE.Mesh | null = null;
    let ringBackMesh: THREE.Mesh | null = null;
    let ringFrontMesh: THREE.Mesh | null = null;
    let isIntersecting = true;
    let isPageVisible = document.visibilityState !== "hidden";
    let lastRenderAt = 0;
    let renderSize = 0;
    const createdGeometries: THREE.BufferGeometry[] = [];
    const createdMaterials: THREE.Material[] = [];
    const createdTextures: THREE.Texture[] = [];
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      canvas,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, ORB_PIXEL_RATIO),
    );

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0, config.cameraZ);
    camera.lookAt(0, 0, 0);

    const ambientLight = new THREE.AmbientLight(0x7f8ea4, 0.12 * Math.PI);
    const keyLight = new THREE.DirectionalLight(0xfff7df, 0.82 * Math.PI);
    const fillLight = new THREE.DirectionalLight(0x6aa9ff, 0.45);
    keyLight.position.set(3.8, 3.1, 4.8);
    fillLight.position.set(-3.2, -1.4, 3.4);
    scene.add(ambientLight, keyLight, fillLight);

    const tiltedPlanetGroup = new THREE.Group();
    tiltedPlanetGroup.rotation.z = toRadians(config.axisTiltDeg);
    scene.add(tiltedPlanetGroup);

    const textureLoader = new THREE.TextureLoader();

    const resize = () => {
      const size = Math.max(canvas.clientWidth, canvas.clientHeight, 80);
      if (size === renderSize) {
        return;
      }

      renderSize = size;
      renderer.setSize(size, size, false);
      camera.aspect = 1;
      camera.updateProjectionMatrix();
    };

    const render = () => {
      renderer.render(scene, camera);
    };

    const animate = (time: number) => {
      const shouldRender =
        visibleRef.current && isIntersecting && isPageVisible && !disposed;

      if (
        shouldRender &&
        (!lastRenderAt || time - lastRenderAt >= ORB_FRAME_INTERVAL_MS)
      ) {
        const frameScale = lastRenderAt
          ? Math.min((time - lastRenderAt) / (1000 / 60), 3)
          : 1;

        if (!reduceMotion) {
          if (planetMesh) {
            planetMesh.rotation.y += config.spinSpeed * frameScale;
          }
          if (ringBackMesh && config.ringSpinSpeed) {
            ringBackMesh.rotation.z += config.ringSpinSpeed * frameScale;
          }
          if (ringFrontMesh && config.ringSpinSpeed) {
            ringFrontMesh.rotation.z += config.ringSpinSpeed * frameScale;
          }
        }

        render();
        lastRenderAt = time;
      }

      frameId = window.requestAnimationFrame(animate);
    };

    const createFallbackPlanet = () => {
      const geometry = new THREE.SphereGeometry(config.radius, 48, 32);
      const material = new THREE.MeshPhongMaterial({
        color: new THREE.Color(config.fallbackColor),
        shininess: 2,
        specular: new THREE.Color("#0f141a"),
      });
      planetMesh = new THREE.Mesh(geometry, material);
      planetMesh.rotation.y = config.initialRotationY ?? 0;
      planetMesh.renderOrder = 1;
      tiltedPlanetGroup.add(planetMesh);
      createdGeometries.push(geometry);
      createdMaterials.push(material);
    };

    const initialisePlanet = async () => {
      try {
        const planetTexture = await loadOrbTexture({
          maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
          maxWidth: ORB_MAX_TEXTURE_WIDTH,
          src: textureSrc,
        });

        if (disposed) {
          planetTexture.dispose();
          return;
        }

        createdTextures.push(planetTexture);

        const geometry = new THREE.SphereGeometry(config.radius, 64, 48);
        const material = new THREE.MeshPhongMaterial({
          color: new THREE.Color("#ffffff"),
          map: planetTexture,
          shininess: 2,
          specular: new THREE.Color("#0f141a"),
        });
        planetMesh = new THREE.Mesh(geometry, material);
        planetMesh.rotation.y = config.initialRotationY ?? 0;
        planetMesh.renderOrder = 1;
        tiltedPlanetGroup.add(planetMesh);
        createdGeometries.push(geometry);
        createdMaterials.push(material);

        if (
          planet === "saturn" &&
          ringTextureSrc &&
          config.ringInnerRadius &&
          config.ringOuterRadius
        ) {
          const ringTexture = await textureLoader.loadAsync(ringTextureSrc);

          if (disposed) {
            ringTexture.dispose();
            return;
          }

          ringTexture.colorSpace = THREE.SRGBColorSpace;
          ringTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
          ringTexture.needsUpdate = true;
          createdTextures.push(ringTexture);

          const ringBackGeometry = new THREE.RingGeometry(
            config.ringInnerRadius,
            config.ringOuterRadius,
            192,
            8,
            Math.PI,
            Math.PI,
          );
          remapRingTextureUvs(
            ringBackGeometry,
            config.ringInnerRadius,
            config.ringOuterRadius,
          );

          const ringFrontGeometry = new THREE.RingGeometry(
            config.ringInnerRadius,
            config.ringOuterRadius,
            192,
            8,
            0,
            Math.PI,
          );
          remapRingTextureUvs(
            ringFrontGeometry,
            config.ringInnerRadius,
            config.ringOuterRadius,
          );

          const ringBackMaterial = new THREE.MeshStandardMaterial({
            alphaMap: ringTexture,
            color: new THREE.Color("#ffe6b2"),
            depthWrite: false,
            emissive: new THREE.Color("#6f5c36"),
            emissiveIntensity: 0.2,
            map: ringTexture,
            metalness: 0,
            opacity: 0.94,
            roughness: 0.82,
            side: THREE.DoubleSide,
            transparent: true,
          });

          const ringFrontMaterial = new THREE.MeshStandardMaterial({
            alphaMap: ringTexture,
            color: new THREE.Color("#fff9e8"),
            depthWrite: false,
            emissive: new THREE.Color("#8a6d38"),
            emissiveIntensity: 0.32,
            map: ringTexture,
            metalness: 0,
            opacity: config.ringOpacity ?? 1,
            roughness: 0.78,
            side: THREE.DoubleSide,
            transparent: true,
          });

          ringBackMesh = new THREE.Mesh(ringBackGeometry, ringBackMaterial);
          ringFrontMesh = new THREE.Mesh(ringFrontGeometry, ringFrontMaterial);

          [ringBackMesh, ringFrontMesh].forEach((mesh) => {
            mesh.rotation.x = Math.PI / 2 - 0.62;
            mesh.rotation.z = -0.12;
          });

          ringBackMesh.renderOrder = 0;
          ringFrontMesh.renderOrder = 2;

          tiltedPlanetGroup.add(ringBackMesh, ringFrontMesh);
          createdGeometries.push(ringBackGeometry, ringFrontGeometry);
          createdMaterials.push(ringBackMaterial, ringFrontMaterial);
        }
      } catch {
        if (!disposed && !planetMesh) {
          createFallbackPlanet();
        }
      }
    };

    resize();
    void initialisePlanet();

    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            resize();
            render();
          });
    resizeObserver?.observe(canvas);
    const intersectionObserver =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            isIntersecting = entry?.isIntersecting ?? true;
          });
    intersectionObserver?.observe(canvas);

    const handleVisibilityChange = () => {
      isPageVisible = document.visibilityState !== "hidden";
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    frameId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      createdGeometries.forEach((geometry) => geometry.dispose());
      createdMaterials.forEach((material) => material.dispose());
      createdTextures.forEach((texture) => texture.dispose());
      renderer.dispose();
    };
  }, [planet, ringTextureSrc, textureSrc]);

  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 block transition-[opacity,transform,filter] duration-500 ease-out",
        visible
          ? active
            ? "scale-110 opacity-100 brightness-110 contrast-[1.04] saturate-[1.04] drop-shadow-[0_0_10px_rgba(255,255,255,0.78)]"
            : "scale-100 opacity-100 brightness-110 contrast-[1.03] saturate-[1.03] drop-shadow-[0_0_10px_rgba(255,255,255,0.78)]"
          : "scale-75 opacity-0",
        className,
      )}
    >
      <canvas ref={canvasRef} className="relative h-full w-full" />
    </span>
  );
}
