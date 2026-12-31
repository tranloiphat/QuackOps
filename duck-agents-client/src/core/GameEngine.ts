import * as THREE from 'three';
import { SoundManager } from '../audio/SoundManager';
import { DuckRigController } from '../render/DuckRigController';
import { DuckMeshBuilder, SwampMapBuilder } from '../render/SceneBuilders';
import { HudController } from '../ui/HudController';
import { NpcFlockService } from './NpcFlockService';
import { PlayerController } from './PlayerController';

interface RingEffect {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

/**
 * [PHAN VUNG: CORE - Game Engine & Loop]
 * Buoc 4: Hanh dong gia dang (Q Quac, E Lan, F Mo), dan 14 con Vit NPC
 * tu boi/di/mo/quac quanh ao va vun banh mi vang.
 */
export class GameEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly mapBuilder = new SwampMapBuilder();
  private readonly hud = new HudController();
  private readonly sound = new SoundManager();
  private readonly flock = new NpcFlockService();
  private readonly player: PlayerController;
  private readonly duckRig = new DuckRigController();
  private readonly clock = new THREE.Clock();

  private elapsedTime = 0;
  private rippleTimer = 0;
  private crumbsCollected = 0;
  private rings: RingEffect[] = [];
  private duckGroup: THREE.Group | null = null;

  private readonly ringGeo = new THREE.RingGeometry(0.28, 0.38, 18);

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

    this.player = new PlayerController(this.canvas, this.mapBuilder, {
      onQuack: () => {
        this.sound.playQuack(0.48, 0.94 + Math.random() * 0.14);
        this.spawnRing(this.player.x, this.player.y + 0.3, this.player.z, 0xffe066, 3.6, 0.55);
        this.flock.triggerNearbyQuackBack(this.player.x, this.player.z);
      },
      onPeck: () => {
        if (this.flock.tryCollectCrumb(this.player.x, this.player.z)) {
          this.crumbsCollected++;
          this.sound.playCrumbPickup();
        }
      },
      onSplash: () => {
        this.sound.playSplash(0.2);
        this.spawnRing(this.player.x, this.mapBuilder.waterLevel + 0.05, this.player.z, 0xffffff, 4.2, 0.75);
      },
      onDive: () => {
        this.sound.playDive(0.45);
        this.spawnRing(this.player.x, this.mapBuilder.waterLevel + 0.05, this.player.z, 0xffffff, 4.5, 0.8);
      },
      onStep: (surface) => {
        this.sound.playStep(surface, surface === 'WATER' ? 0.2 : 0.22);
      },
    });

    // Tai truoc file quack.mp3 ngay khi nguoi choi click lan dau
    this.canvas.addEventListener('click', () => this.sound.preload(), { once: true });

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

  private spawnRing(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    maxScale: number,
    maxAge: number
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.rings.push({ mesh, age: 0, maxAge, maxScale });
  }

  private updateRings(dt: number): void {
    if (this.player.inWater && this.player.horizontalSpeed > 0.6) {
      this.rippleTimer -= dt;
      if (this.rippleTimer <= 0) {
        this.rippleTimer = 0.22;
        this.spawnRing(this.player.x, this.mapBuilder.waterLevel + 0.04, this.player.z, 0xffffff, 3.2, 0.85);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      const t = r.age / r.maxAge;
      if (t >= 1) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const scale = 1 + t * (r.maxScale - 1);
      r.mesh.scale.set(scale, scale, 1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - t);
    }
  }

  public async start(): Promise<void> {
    this.mapBuilder.build(this.scene);
    this.flock.spawnBreadCrumbs(this.scene, this.mapBuilder, 16);

    try {
      // Load 1 lan lam mau goc, sau do clone cho Player + 14 con NPC (Flyweight Pattern)
      this.duckGroup = await DuckMeshBuilder.loadDuckModel('/assets/models/duck.glb');
      this.duckRig.attachToModel(this.duckGroup);
      this.scene.add(this.duckGroup);

      await this.flock.spawnFlock(this.scene, this.mapBuilder, 14);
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

    this.flock.update(
      dt,
      this.elapsedTime,
      this.mapBuilder,
      this.player,
      (npc) => {
        const dist = Math.hypot(npc.x - this.player.x, npc.z - this.player.z);
        if (dist < 18) {
          const vol = Math.max(0.06, 0.32 * (1 - dist / 18));
          this.sound.playQuack(vol, 0.88 + Math.random() * 0.26);
          this.spawnRing(npc.x, npc.y + 0.25, npc.z, 0xffe066, 2.8, 0.45);
        }
      },
      (rx, rz) => {
        this.spawnRing(rx, this.mapBuilder.waterLevel + 0.04, rz, 0xffffff, 3.0, 0.8);
      }
    );

    this.updateRings(dt);
    this.player.updateCamera(this.camera, dt);
    this.hud.updateHud(this.player, this.crumbsCollected, this.flock.npcs.length);

    this.renderer.render(this.scene, this.camera);
  };
}
