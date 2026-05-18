declare module "three" {
  export const AdditiveBlending: number;
  export const RGBAFormat: number;
  export const DoubleSide: number;
  export const SRGBColorSpace: string;

  export namespace MathUtils {
    function degToRad(degrees: number): number;
    function radToDeg(radians: number): number;
  }

  export class Color {
    constructor(value?: number | string);
  }

  export class Euler {
    x: number;
    y: number;
    z: number;
    constructor(x?: number, y?: number, z?: number, order?: string);
    set(x: number, y: number, z: number, order?: string): this;
  }

  export class Vector3 {
    constructor(x?: number, y?: number, z?: number);
    set(x: number, y: number, z: number): this;
    copy(vector: Vector3): this;
    multiplyScalar(scale: number): this;
    normalize(): this;
  }

  export class Texture {
    colorSpace: string;
    anisotropy: number;
    needsUpdate: boolean;
    dispose(): void;
  }

  export class DataTexture extends Texture {
    constructor(
      data: Uint8Array,
      width: number,
      height: number,
      format?: number,
    );
  }

  export class TextureLoader {
    loadAsync(url: string): Promise<Texture>;
  }

  export class CanvasTexture extends Texture {
    constructor(canvas: HTMLCanvasElement);
  }

  export class Material {
    dispose(): void;
  }

  export class BufferAttribute {
    count: number;
    needsUpdate: boolean;
    getX(index: number): number;
    getY(index: number): number;
    setXY(index: number, x: number, y: number): this;
  }

  export class BufferGeometry {
    attributes: Record<string, BufferAttribute>;
    dispose(): void;
  }

  export class SphereGeometry extends BufferGeometry {
    constructor(
      radius?: number,
      widthSegments?: number,
      heightSegments?: number,
    );
  }

  export class RingGeometry extends BufferGeometry {
    constructor(
      innerRadius?: number,
      outerRadius?: number,
      thetaSegments?: number,
      phiSegments?: number,
      thetaStart?: number,
      thetaLength?: number,
    );
  }

  export class Shader {
    uniforms: Record<string, { value: unknown }>;
    vertexShader: string;
    fragmentShader: string;
  }

  export class Object3D {
    userData: Record<string, unknown>;
    position: Vector3;
    renderOrder: number;
    rotation: Euler;
    scale: Vector3;
    add(...objects: Object3D[]): this;
    lookAt(x: number, y: number, z: number): void;
    traverse(callback: (object: Object3D) => void): void;
  }

  export class Group extends Object3D {}

  export class Scene extends Object3D {
    remove(...objects: Object3D[]): this;
  }

  export class Camera extends Object3D {}

  export class PerspectiveCamera extends Camera {
    aspect: number;
    constructor(fov?: number, aspect?: number, near?: number, far?: number);
    updateProjectionMatrix(): void;
  }

  export interface WebGLRendererParameters {
    alpha?: boolean;
    antialias?: boolean;
    canvas?: HTMLCanvasElement;
    premultipliedAlpha?: boolean;
    powerPreference?: "default" | "high-performance" | "low-power";
    preserveDrawingBuffer?: boolean;
  }

  export class WebGLRenderer {
    domElement: HTMLCanvasElement;
    outputColorSpace: string;
    capabilities: {
      getMaxAnisotropy(): number;
    };
    constructor(parameters?: WebGLRendererParameters);
    dispose(): void;
    render(scene: Scene, camera: Camera): void;
    setClearColor(color: number | string | Color, alpha?: number): void;
    setPixelRatio(value: number): void;
    setSize(width: number, height: number, updateStyle?: boolean): void;
  }

  export class Light extends Object3D {}

  export class AmbientLight extends Light {
    constructor(color?: number | string, intensity?: number);
  }

  export class DirectionalLight extends Light {
    constructor(color?: number | string, intensity?: number);
  }

  export class MeshPhongMaterial extends Material {
    map?: Texture | null;
    constructor(parameters?: Record<string, unknown>);
    customProgramCacheKey?: () => string;
    onBeforeCompile?: (shader: Shader) => void;
  }

  export class MeshStandardMaterial extends Material {
    constructor(parameters?: Record<string, unknown>);
  }

  export class Mesh extends Object3D {
    geometry: BufferGeometry;
    material: Material;
    constructor(geometry?: BufferGeometry, material?: Material);
  }

  export class SpriteMaterial extends Material {
    constructor(parameters?: Record<string, unknown>);
  }

  export class Sprite extends Object3D {
    material: SpriteMaterial;
    scale: Vector3;
    constructor(material?: SpriteMaterial);
    raycast(raycaster: unknown, intersects: unknown[]): void;
  }
}
