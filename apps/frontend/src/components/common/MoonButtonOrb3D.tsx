"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { loadOrbTexture } from "@/components/common/orb3dTexture";
import { cn } from "@/lib/utils";

type MoonButtonOrb3DProps = {
  className?: string;
  glow?: "docked" | "floating" | "none";
  textureSrc?: string;
};

const MOON_AXIS_TILT_DEG = 6.68;
const MOON_SPIN_SPEED = 0.017;
const ORB_FRAME_INTERVAL_MS = 1000 / 24;
const ORB_MAX_TEXTURE_WIDTH = 1024;
const ORB_PIXEL_RATIO = 1.25;

function toRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

export function MoonButtonOrb3D({
  className,
  glow = "floating",
  textureSrc = "/textures/moon-1024-sharp.jpg",
}: MoonButtonOrb3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return undefined;
    }

    let disposed = false;
    let frameId = 0;
    let moonMesh: THREE.Mesh | null = null;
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
      premultipliedAlpha: false,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, ORB_PIXEL_RATIO),
    );

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0, 3.55);
    camera.lookAt(0, 0, 0);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.92);
    const keyLight = new THREE.DirectionalLight(0xfffbf1, 3.65);
    const fillLight = new THREE.DirectionalLight(0xdcecff, 0.9);
    const rimLight = new THREE.DirectionalLight(0xffffff, 1.55);
    keyLight.position.set(-2.4, 2.9, 4.4);
    fillLight.position.set(2.8, -1.8, 2.6);
    rimLight.position.set(2.4, 1.5, -2.8);
    scene.add(ambientLight, keyLight, fillLight, rimLight);

    const moonGroup = new THREE.Group();
    moonGroup.rotation.z = toRadians(MOON_AXIS_TILT_DEG);
    scene.add(moonGroup);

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
      const shouldRender = isIntersecting && isPageVisible && !disposed;

      if (
        shouldRender &&
        (!lastRenderAt || time - lastRenderAt >= ORB_FRAME_INTERVAL_MS)
      ) {
        const frameScale = lastRenderAt
          ? Math.min((time - lastRenderAt) / (1000 / 60), 3)
          : 1;

        if (!reduceMotion && moonMesh) {
          moonMesh.rotation.y += MOON_SPIN_SPEED * frameScale;
        }

        render();
        lastRenderAt = time;
      }

      frameId = window.requestAnimationFrame(animate);
    };

    const createFallbackMoon = () => {
      const geometry = new THREE.SphereGeometry(1, 48, 32);
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color("#dfe1dc"),
        emissive: new THREE.Color("#ffffff"),
        emissiveIntensity: 0.015,
        metalness: 0.01,
        roughness: 0.86,
      });
      moonMesh = new THREE.Mesh(geometry, material);
      moonGroup.add(moonMesh);
      createdGeometries.push(geometry);
      createdMaterials.push(material);
    };

    const initialiseMoon = async () => {
      try {
        const moonTexture = await loadOrbTexture({
          maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
          maxWidth: ORB_MAX_TEXTURE_WIDTH,
          src: textureSrc,
        });

        if (disposed) {
          moonTexture.dispose();
          return;
        }

        createdTextures.push(moonTexture);

        const geometry = new THREE.SphereGeometry(1, 64, 48);
        const material = new THREE.MeshStandardMaterial({
          color: new THREE.Color("#f0f1ec"),
          emissive: new THREE.Color("#ffffff"),
          emissiveIntensity: 0.016,
          map: moonTexture,
          metalness: 0.01,
          roughness: 0.88,
        });
        moonMesh = new THREE.Mesh(geometry, material);
        moonGroup.add(moonMesh);
        createdGeometries.push(geometry);
        createdMaterials.push(material);
      } catch {
        if (!disposed && !moonMesh) {
          createFallbackMoon();
        }
      }
    };

    resize();
    void initialiseMoon();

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
  }, [textureSrc]);

  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 block",
        glow === "floating" &&
          "brightness-110 drop-shadow-[0_0_10px_rgba(255,255,255,0.78)]",
        glow === "docked" &&
          "brightness-105 drop-shadow-[0_0_8px_rgba(255,255,255,0.5)]",
        className,
      )}
    >
      <canvas ref={canvasRef} className="h-full w-full" />
    </span>
  );
}
