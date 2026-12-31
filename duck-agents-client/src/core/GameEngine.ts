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

interface BulletTracer {
  line: THREE.Line;
  life: number;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  vy: number;
  age: number;
  maxAge: number;
}

interface BreadBombEntity {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuseTimer: number;
  mesh: THREE.Group;
}

/**
 * [PHAN VUNG: CORE - Game Engine & Loop]
 * Buoc 5: Gan kinh ram den + sung luc Revolver (.glb) len con vit,
 * ban raycast + phat ban nham NPC, ong nhom 4.0x, luu dan banh mi & REVEALED!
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
  private tracers: BulletTracer[] = [];
  private smokePuffs: SmokePuff[] = [];
  private bombs: BreadBombEntity[] = [];

  private duckGroup: THREE.Group | null = null;
  private sunglassesMesh: THREE.Group | null = null;
  private revolverMesh: THREE.Group | null = null;
  private muzzleFlashMesh: THREE.Mesh | null = null;
  private muzzleLight: THREE.PointLight | null = null;
  private muzzleFlashTimer = 0;

  private readonly ringGeo = new THREE.RingGeometry(0.28, 0.38, 18);
  private readonly smokeGeo = new THREE.DodecahedronGeometry(0.12, 0);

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
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 5);
          this.sound.playCrumbPickup();
          this.hud.showToast('+1 Bread Crumb! (+5 HP)', 1200);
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
      onShoot: () => {
        this.handlePlayerShot();
      },
      onReload: () => {
        this.sound.playReload(0.45);
        this.hud.showToast('Reloading Revolver...', 1100);
      },
      onThrowBomb: () => {
        this.spawnBreadBomb();
      },
    });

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

  private handlePlayerShot(): void {
    this.sound.playRevolver(0.5);
    this.muzzleFlashTimer = 0.065;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);

    // Diem xuat phat dan ngay tai dau nong sung ben phai
    const muzzleWorld = new THREE.Vector3(this.player.x, this.player.y + 0.68, this.player.z);
    if (this.muzzleFlashMesh) {
      this.muzzleFlashMesh.getWorldPosition(muzzleWorld);
    }

    // Tao 2 cum khoi sung bay len tu dau nong
    for (let s = 0; s < 2; s++) {
      const smokeMat = new THREE.MeshBasicMaterial({
        color: 0xe5e7eb,
        transparent: true,
        opacity: 0.65,
      });
      const puff = new THREE.Mesh(this.smokeGeo, smokeMat);
      puff.position.set(
        muzzleWorld.x + (Math.random() - 0.5) * 0.12,
        muzzleWorld.y + (Math.random() - 0.5) * 0.08,
        muzzleWorld.z + (Math.random() - 0.5) * 0.12
      );
      this.scene.add(puff);
      this.smokePuffs.push({ mesh: puff, vy: 1.1 + s * 0.5, age: 0, maxAge: 0.45 });
    }

    const origin = muzzleWorld;
    let hitNpcIndex = -1;
    let bestDist = 55;

    for (let i = 0; i < this.flock.npcs.length; i++) {
      const npc = this.flock.npcs[i];
      const center = new THREE.Vector3(npc.x, npc.y + 0.65, npc.z);
      const sphere = new THREE.Sphere(center, 0.75);
      const hitPoint = new THREE.Vector3();
      if (raycaster.ray.intersectSphere(sphere, hitPoint)) {
        const dist = origin.distanceTo(hitPoint);
        if (dist < bestDist) {
          bestDist = dist;
          hitNpcIndex = i;
        }
      }
    }

    const endPoint =
      hitNpcIndex >= 0
        ? new THREE.Vector3(
            this.flock.npcs[hitNpcIndex].x,
            this.flock.npcs[hitNpcIndex].y + 0.65,
            this.flock.npcs[hitNpcIndex].z
          )
        : origin.clone().add(raycaster.ray.direction.clone().multiplyScalar(42));

    this.spawnTracer(origin, endPoint, 0xffe066);

    if (hitNpcIndex >= 0) {
      // Phat ban nham vit NPC vo toi!
      this.player.hp = Math.max(0, this.player.hp - 25);
      this.player.revealedTimer = Math.max(this.player.revealedTimer, 8.0);
      this.sound.playHit(true);
      this.hud.showToast('⚠️ Innocent NPC Duck! (-25 HP & REVEALED 8s)', 2200, true);

      if (this.player.hp <= 0) {
        this.hud.showToast('💀 Too many NPC penalties! Respawning on dock...', 2400, true);
        this.player.respawnOnDock();
      }
    }
  }

  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3, colorHex: number): void {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.14 });
  }

  private spawnBreadBomb(): void {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.normalize();

    const group = new THREE.Group();
    const loaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.28, 0.65),
      new THREE.MeshStandardMaterial({ color: 0xd99b43, roughness: 0.8, flatShading: true })
    );
    const fuseLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3b30 })
    );
    fuseLight.position.y = 0.22;
    group.add(loaf, fuseLight);
    group.position.set(this.player.x, this.player.y + 0.9, this.player.z);
    this.scene.add(group);

    this.bombs.push({
      x: this.player.x,
      y: this.player.y + 0.9,
      z: this.player.z,
      vx: dir.x * 13,
      vy: Math.max(4.5, dir.y * 9 + 5),
      vz: dir.z * 13,
      fuseTimer: 3.0,
      mesh: group,
    });

    this.hud.showToast('🍞 Bread Bomb thrown! Nearby ducks are flocking...', 1800);
  }

  private updateBombs(dt: number): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.fuseTimer -= dt;

      const floorY = this.mapBuilder.getGroundHeight(b.x, b.z) + 0.18;
      if (b.y > floorY || b.vy > 0) {
        b.vy -= 16 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        if (b.y <= floorY) {
          b.y = floorY;
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
          this.sound.playSplash(0.22);
          this.flock.attractNearbyNpcs(b.x, b.z);
        }
      }

      b.mesh.position.set(b.x, b.y, b.z);
      b.mesh.rotation.y += dt * 3;

      if (b.fuseTimer <= 0) {
        this.sound.playExplosion(0.5);
        this.spawnRing(b.x, floorY + 0.1, b.z, 0xff6b35, 14, 0.55);
        this.scene.remove(b.mesh);
        this.bombs.splice(i, 1);
      }
    }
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
      opacity: 0.65,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.rings.push({ mesh, age: 0, maxAge, maxScale });
  }

  private updateRingsAndTracers(dt: number): void {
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
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.65 * (1 - t);
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dt;
      if (this.tracers[i].life <= 0) {
        this.scene.remove(this.tracers[i].line);
        this.tracers[i].line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const p = this.smokePuffs[i];
      p.age += dt;
      const t = p.age / p.maxAge;
      if (t >= 1) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.smokePuffs.splice(i, 1);
        continue;
      }
      p.mesh.position.y += p.vy * dt;
      const scale = 1 + t * 2.4;
      p.mesh.scale.setScalar(scale);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.65 * (1 - t);
    }
  }

  private attachSpyGear(): void {
    if (!this.duckGroup) return;

    // Load kinh ram den & sung luc Revolver cua ban da tao bang Tripo
    DuckMeshBuilder.loadPropModel('/assets/models/sunglasses.glb', 0.66)
      .then((glasses) => {
        if (!this.duckGroup) return;
        // Dat kinh o vi tri chuan tren mat vit khi o tu the nghi (rest pose),
        // sau do dung headBone.attach() de kinh dinh chat vao khop xuong Head!
        this.duckRig.resetToRestPose();
        glasses.position.set(0, 1.07, -0.26);
        glasses.rotation.y = Math.PI;
        glasses.visible = false;
        this.duckGroup.add(glasses);
        this.duckGroup.updateMatrixWorld(true);

        const headBone = this.duckRig.getBone('Head');
        if (headBone) {
          headBone.attach(glasses);
        }
        this.sunglassesMesh = glasses;
      })
      .catch((err) => console.error('Failed to load sunglasses.glb:', err));

    DuckMeshBuilder.loadPropModel('/assets/models/revolver.glb', 0.72)
      .then((gun) => {
        // Dat sung ben canh phai, nong sung chia thang ve phia truoc (-Z)
        gun.position.set(0.48, 0.58, -0.24);
        gun.rotation.y = Math.PI;
        gun.visible = false;

        // Tia lua dau nong (Muzzle Flash) + anh sang chop khi ban
        const flashMesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.14, 0),
          new THREE.MeshBasicMaterial({ color: 0xffd166 })
        );
        // Vi gun xoay Y = PI, dau nong nam o +Z trong khong gian local cua gun
        flashMesh.position.set(0, 0.14, 0.42);
        flashMesh.visible = false;
        gun.add(flashMesh);

        const flashLight = new THREE.PointLight(0xffb703, 4.5, 6);
        flashLight.position.copy(flashMesh.position);
        flashLight.visible = false;
        gun.add(flashLight);

        this.muzzleFlashMesh = flashMesh;
        this.muzzleLight = flashLight;
        this.revolverMesh = gun;
        this.duckGroup?.add(gun);
      })
      .catch((err) => console.error('Failed to load revolver.glb:', err));
  }

  public async start(): Promise<void> {
    this.mapBuilder.build(this.scene);
    this.flock.spawnBreadCrumbs(this.scene, this.mapBuilder, 16);

    try {
      this.duckGroup = await DuckMeshBuilder.loadDuckModel('/assets/models/duck.glb');
      this.duckRig.attachToModel(this.duckGroup);
      this.scene.add(this.duckGroup);
      this.attachSpyGear();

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

    // An than vit cua chinh minh khi soi ong nhom goc nhin thu nhat
    if (this.duckGroup) {
      this.duckGroup.visible = !this.player.isZooming;
    }

    // An/hien kinh ram & sung luc + animation giat nong sung (recoil) + chop lua
    const showSpyGear = this.player.isArmed() || this.player.revealedTimer > 0;
    if (this.sunglassesMesh) {
      this.sunglassesMesh.visible = showSpyGear && !this.player.isZooming;
    }
    if (this.revolverMesh) {
      this.revolverMesh.visible = this.player.activeSlot === 1 && !this.player.isZooming;
      const r = this.player.recoilAmount;
      // Giat lui + hat nong len khi ban, hoac xoay nhe khi dang nap dan (R)
      const reloadSpin = this.player.reloadTimer > 0 ? this.player.reloadTimer * 10 : 0;
      this.revolverMesh.position.set(0.48, 0.58 + r * 0.08, -0.24 + r * 0.16);
      this.revolverMesh.rotation.set(-r * 0.65 - reloadSpin, Math.PI, 0);
    }
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      const flashOn = this.muzzleFlashTimer > 0;
      if (this.muzzleFlashMesh) {
        this.muzzleFlashMesh.visible = flashOn;
        this.muzzleFlashMesh.rotation.z += dt * 30;
      }
      if (this.muzzleLight) {
        this.muzzleLight.visible = flashOn;
      }
    }

    this.updateBombs(dt);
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

    this.updateRingsAndTracers(dt);
    this.player.updateCamera(this.camera, dt);
    this.hud.updateHud(this.player, this.crumbsCollected, this.flock.npcs.length);

    this.renderer.render(this.scene, this.camera);
  };
}
