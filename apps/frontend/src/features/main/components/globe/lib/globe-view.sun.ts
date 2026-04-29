import * as THREE from "three";

function getDayOfYearUtc(date: Date) {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 0);
  const currentDay = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
  return Math.floor((currentDay - startOfYear) / 86_400_000);
}

function normalizeLongitude(longitude: number) {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

export function getSubsolarCoordinates(date: Date) {
  const dayOfYear = getDayOfYearUtc(date);
  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3_600 +
    date.getUTCMilliseconds() / 3_600_000;
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (utcHours - 12) / 24);
  const equationOfTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const declination =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  const utcMinutes = utcHours * 60;

  return {
    lat: THREE.MathUtils.radToDeg(declination),
    lng: normalizeLongitude(180 - utcMinutes / 4 - equationOfTime / 4),
  };
}

export function disposeSunGroup(group: THREE.Group) {
  const sunTexture = group.userData.sunTexture as THREE.Texture | undefined;
  const glowTexture = group.userData.glowTexture as THREE.Texture | undefined;
  if (sunTexture) {
    sunTexture.dispose();
  }
  if (glowTexture) {
    glowTexture.dispose();
  }

  group.traverse((object: THREE.Object3D) => {
    if (!(object instanceof THREE.Sprite)) return;
    object.material.dispose();
  });
}

export function createSunGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;

  const context = canvas.getContext("2d");
  if (!context) return null;

  const center = canvas.width / 2;
  const radius = canvas.width / 2;

  const radialGradient = context.createRadialGradient(
    center,
    center,
    0,
    center,
    center,
    radius,
  );
  radialGradient.addColorStop(0, "rgba(255, 248, 220, 0.95)");
  radialGradient.addColorStop(0.1, "rgba(255, 239, 192, 0.9)");
  radialGradient.addColorStop(0.22, "rgba(255, 204, 120, 0.62)");
  radialGradient.addColorStop(0.42, "rgba(255, 164, 72, 0.28)");
  radialGradient.addColorStop(0.68, "rgba(255, 126, 38, 0.11)");
  radialGradient.addColorStop(1, "rgba(255, 112, 24, 0)");
  context.fillStyle = radialGradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.save();
  context.translate(center, center);
  context.globalCompositeOperation = "lighter";

  for (let index = 0; index < 12; index += 1) {
    context.rotate(Math.PI / 12);
    const beamGradient = context.createLinearGradient(0, -radius, 0, radius);
    beamGradient.addColorStop(0, "rgba(255, 210, 120, 0)");
    beamGradient.addColorStop(0.46, "rgba(255, 210, 120, 0)");
    beamGradient.addColorStop(0.5, "rgba(255, 233, 176, 0.32)");
    beamGradient.addColorStop(0.54, "rgba(255, 210, 120, 0)");
    beamGradient.addColorStop(1, "rgba(255, 210, 120, 0)");
    context.fillStyle = beamGradient;
    context.fillRect(-7, -radius, 14, radius * 2);
  }

  context.restore();

  return new THREE.CanvasTexture(canvas);
}
