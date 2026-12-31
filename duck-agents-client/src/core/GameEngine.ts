import * as THREE from 'three';
import { DuckRigController } from '../render/DuckRigController';
import { DuckMeshBuilder, SwampMapBuilder } from '../render/SceneBuilders';
import { HudController } from '../ui/HudController';
import { PlayerController } from './PlayerController';

interface WaterRipple {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

/**
 * [PHAN VUNG: CORE - Game Engine & Loop]
 * Buoc 3 (nang cap): Dieu khien vit muot voi DuckAnimator (chan buoc so le, dau gat gu),
 * vat ly re kieu chim that va hieu ung song nuoc khi boi.
 */
export class GameEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly mapBuilder = new SwampMapBuilder();
  private readonly hud = new HudController();
  private readonly player: PlayerController;
  private readonly duckRig = new DuckRigController();
  private readonly clock = new THREE.Clock();

  private elapsedTime = 0;
  private rippleTimer = 0;
  private ripples: WaterRipple[] = [];
  private duckGroup: THREE.Group | null = null;

  private readonly rippleGeo = new THREE.RingGeometry(0.28, 0.38, 18);

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd6e6);
    this.scene.fog = new THREE.FogExp2(0x9bd6e6, 0.011);

    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.1,
      160
    );

    this.player = new PlayerController(this.canvas, this.mapBuilder);

    this.setupLights();
    this.handleResize();
  }

  private setupLights(): void {
    const hemiLight = new THREE.HemisphereLight(0xdff6ff, 0x3b5e34, 0.9);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff5d6, 1.35);
    sunLight.position.set(26, 40, 22);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 110;
    const d = 42;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    this.scene.add(sunLight);
  }

  private handleResize(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  private spawnWaterRipple(x: number, z: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.rippleGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, this.mapBuilder.waterLevel + 0.04, z);
    this.scene.add(mesh);
    this.ripples.push({ mesh, age: 0, maxAge: 0.9 });
  }

  private updateWaterRipples(dt: number): void {
    if (this.player.inWater && this.player.horizontalSpeed > 0.6) {
      this.rippleTimer -= dt;
      if (this.rippleTimer <= 0) {
        this.rippleTimer = 0.22;
        this.spawnWaterRipple(this.player.x, this.player.z);
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      const t = r.age / r.maxAge;
      if (t >= 1) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.ripples.splice(i, 1);
        continue;
      }
      const scale = 1 + t * 3.0;
      r.mesh.scale.set(scale, scale, 1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - t);
    }
  }

  public async start(): Promise<void> {
    this.mapBuilder.build(this.scene);

    try {
      this.duckGroup = await DuckMeshBuilder.loadDuckModel('/assets/models/duck.glb');
      this.duckRig.attachToModel(this.duckGroup);
      this.scene.add(this.duckGroup);
    } catch (err) {
      console.error('Failed to load duck.glb:', err);
    }

    this.animate();
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsedTime += dt;

    this.mapBuilder.update(this.elapsedTime);
    this.player.update(dt, this.elapsedTime, this.duckGroup, this.duckRig);
    this.updateWaterRipples(dt);
    this.player.updateCamera(this.camera, dt);
    this.hud.updateMovementHud(this.player);

    this.renderer.render(this.scene, this.camera);
  };
}
