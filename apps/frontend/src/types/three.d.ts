declare module "three" {
  export const AdditiveBlending: number;
  export const RGBAFormat: number;
  export const SRGBColorSpace: string;

  export namespace MathUtils {
    function radToDeg(radians: number): number;
  }

  export class Color {
    constructor(value?: number | string);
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

  export class Shader {
    uniforms: Record<string, { value: unknown }>;
    vertexShader: string;
    fragmentShader: string;
  }

  export class Object3D {
    userData: Record<string, unknown>;
    position: Vector3;
    add(...objects: Object3D[]): this;
    traverse(callback: (object: Object3D) => void): void;
  }

  export class Group extends Object3D {}

  export class Scene extends Object3D {
    remove(...objects: Object3D[]): this;
  }

  export class Camera extends Object3D {}

  export class WebGLRenderer {
    capabilities: {
      getMaxAnisotropy(): number;
    };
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
