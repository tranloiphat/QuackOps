import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface DockRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
}

export interface CircleObstacle {
  x: number;
  z: number;
  radius: number;
}

/**
 * [PHAN VUNG: RENDER - 3D Swamp Pond Map]
 * Dung ban do Ao ho / Dam lay Low-Poly:
 * - Mat nuoc ao o trung tam (ban kinh 21)
 * - Bo dat co bao quanh (ban kinh 35)
 * - 2 cau go vuon ra mat ao
 * - La sen, hoa sen, bui lau say, cay dam lay & da
 *
 * Dong thoi cung cap 4 ham toan hoc phang (x, z) de sau nay dung cho
 * dieu khien vit, AI va dong bo chinh xac voi Spring Boot Server.
 */
export class SwampMapBuilder {
  public readonly pondRadius = 21;
  public readonly mapRadius = 35;
  public readonly waterLevel = 0.0;
  public readonly bankLevel = 0.55;

  public readonly docks: DockRect[] = [
    // Cau go phia Nam (diem spawn cua nguoi choi)
    { minX: -2.4, maxX: 2.4, minZ: 15.0, maxZ: 24.5, topY: 0.72 },
    // Cau go phia Bac
    { minX: -2.2, maxX: 2.2, minZ: -24.5, maxZ: -15.5, topY: 0.72 },
  ];

  public readonly obstacles: CircleObstacle[] = [];
  private waterMesh: THREE.Mesh | null = null;

  public build(scene: THREE.Scene): void {
    this.buildPondWater(scene);
    this.buildOuterBank(scene);
    this.buildDocks(scene);
    this.buildLilyPads(scene);
    this.buildReeds(scene);
    this.buildPerimeterProps(scene);
  }

  public update(elapsedTime: number): void {
    if (this.waterMesh) {
      // Hieu ung mat nuoc nhip nhang nhe
      this.waterMesh.position.y = this.waterLevel + Math.sin(elapsedTime * 1.8) * 0.03;
    }
  }

  // --- 4 HAM DIA HINH PHANG (x, z) ---

  public isOnDock(x: number, z: number): DockRect | null {
    for (const d of this.docks) {
      if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
        return d;
      }
    }
    return null;
  }

  public isPointInWater(x: number, z: number): boolean {
    if (this.isOnDock(x, z)) return false;
    return Math.hypot(x, z) < this.pondRadius - 0.2;
  }

  public getGroundHeight(x: number, z: number): number {
    const dock = this.isOnDock(x, z);
    if (dock) return dock.topY;

    const dist = Math.hypot(x, z);
    if (dist < this.pondRadius - 0.2) {
      return this.waterLevel;
    }
    return this.bankLevel;
  }

  public clampToMap(x: number, z: number, duckRadius = 0.55): { x: number; z: number } {
    let nx = x;
    let nz = z;

    // Day muot ra khoi than cay & tang da quanh bo
    for (const obs of this.obstacles) {
      const dx = nx - obs.x;
      const dz = nz - obs.z;
      const dist = Math.hypot(dx, dz);
      const minDist = obs.radius + duckRadius;
      if (dist > 0.0001 && dist < minDist) {
        const push = minDist - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      }
    }

    const dist = Math.hypot(nx, nz);
    const maxR = this.mapRadius - 2.0;
    if (dist > maxR) {
      const scale = maxR / dist;
      return { x: nx * scale, z: nz * scale };
    }
    return { x: nx, z: nz };
  }

  // --- CAC HAM DUNG HINH 3D LOW-POLY ---

  private buildPondWater(scene: THREE.Scene): void {
    // Day ao mau xanh reu sam
    const pondFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(this.pondRadius + 2, this.pondRadius + 2, 1, 32),
      new THREE.MeshStandardMaterial({ color: 0x16423c, roughness: 0.95 })
    );
    pondFloor.position.y = -1.1;
    pondFloor.receiveShadow = true;
    scene.add(pondFloor);

    // Mat nuoc xanh ngoc trong mo
    const waterGeo = new THREE.CircleGeometry(this.pondRadius + 1.2, 36);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x2a9d8f,
      roughness: 0.25,
      metalness: 0.08,
      transparent: true,
      opacity: 0.84,
      flatShading: true,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = this.waterLevel;
    this.waterMesh.receiveShadow = true;
    scene.add(this.waterMesh);
  }

  private buildOuterBank(scene: THREE.Scene): void {
    // Vong bo dat co xanh bao quanh ao
    const bankShape = new THREE.Shape();
    bankShape.absarc(0, 0, this.mapRadius + 8, 0, Math.PI * 2, false);

    const pondHole = new THREE.Path();
    pondHole.absarc(0, 0, this.pondRadius, 0, Math.PI * 2, true);
    bankShape.holes.push(pondHole);

    const bankGeo = new THREE.ExtrudeGeometry(bankShape, {
      depth: 1.4,
      bevelEnabled: true,
      bevelThickness: 0.25,
      bevelSize: 0.6,
      bevelSegments: 2,
      curveSegments: 32,
    });
    bankGeo.rotateX(Math.PI / 2);

    const bankMat = new THREE.MeshStandardMaterial({
      color: 0x4d7c3f,
      roughness: 0.9,
      flatShading: true,
    });
    const bankMesh = new THREE.Mesh(bankGeo, bankMat);
    // Tru di bevelThickness (0.25) de mat tren cung cua bo co nam CHINH XAC tai this.bankLevel
    bankMesh.position.y = this.bankLevel - 0.25;
    bankMesh.receiveShadow = true;
    scene.add(bankMesh);
  }

  private buildDocks(scene: THREE.Scene): void {
    const plankMat = new THREE.MeshStandardMaterial({
      color: 0x8d5b34,
      roughness: 0.88,
      flatShading: true,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x5c3a21,
      roughness: 0.9,
      flatShading: true,
    });

    for (const dock of this.docks) {
      const width = dock.maxX - dock.minX;
      const length = dock.maxZ - dock.minZ;
      const centerX = (dock.minX + dock.maxX) / 2;
      const centerZ = (dock.minZ + dock.maxZ) / 2;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.24, length), plankMat);
      deck.position.set(centerX, dock.topY - 0.12, centerZ);
      deck.castShadow = true;
      deck.receiveShadow = true;
      scene.add(deck);

      const corners = [
        [dock.minX + 0.25, dock.minZ + 0.3],
        [dock.maxX - 0.25, dock.minZ + 0.3],
        [dock.minX + 0.25, dock.maxZ - 0.3],
        [dock.maxX - 0.25, dock.maxZ - 0.3],
      ];
      for (const [px, pz] of corners) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.2, 6), postMat);
        post.position.set(px, 0.2, pz);
        post.castShadow = true;
        scene.add(post);
      }
    }
  }

  private buildLilyPads(scene: THREE.Scene): void {
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x2d8a4e,
      roughness: 0.75,
      flatShading: true,
    });
    const lotusMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      roughness: 0.5,
      flatShading: true,
    });

    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2 + (i % 3) * 0.18;
      const radius = 4.5 + ((i * 5.7) % 13.5);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (this.isOnDock(x, z)) continue;

      const size = 0.75 + (i % 4) * 0.22;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(size, size, 0.06, 9), padMat);
      pad.position.set(x, this.waterLevel + 0.04, z);
      pad.receiveShadow = true;
      scene.add(pad);

      if (i % 4 === 0) {
        const flower = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), lotusMat);
        flower.position.set(x, this.waterLevel + 0.22, z);
        scene.add(flower);
      }
    }
  }

  private buildReeds(scene: THREE.Scene): void {
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0x3f6e33,
      roughness: 0.85,
      flatShading: true,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0x5c361d,
      roughness: 0.9,
      flatShading: true,
    });

    for (let c = 0; c < 18; c++) {
      const angle = (c / 18) * Math.PI * 2 + 0.15;
      const radius = this.pondRadius - 0.8 + (c % 2) * 1.8;
      const cx = Math.cos(angle) * radius;
      const cz = Math.sin(angle) * radius;
      if (this.isOnDock(cx, cz)) continue;

      const group = new THREE.Group();
      group.position.set(cx, 0, cz);
      for (let s = 0; s < 5; s++) {
        const ox = Math.cos(s * 1.3) * 0.55;
        const oz = Math.sin(s * 1.3) * 0.55;
        const height = 1.8 + (s % 3) * 0.55;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, height, 5), stemMat);
        stem.position.set(ox, height / 2, oz);
        stem.rotation.z = (s - 2) * 0.06;
        group.add(stem);

        if (s % 2 === 0) {
          const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.36, 6), tipMat);
          tip.position.set(ox, height - 0.25, oz);
          group.add(tip);
        }
      }
      scene.add(group);
    }
  }

  private buildPerimeterProps(scene: THREE.Scene): void {
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x5b402a,
      roughness: 0.92,
      flatShading: true,
    });
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0x2f5d31,
      roughness: 0.85,
      flatShading: true,
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x6b7280,
      roughness: 0.9,
      flatShading: true,
    });

    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const dist = this.mapRadius - 2.5 + (i % 3) * 1.6;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      const tree = new THREE.Group();
      tree.position.set(x, this.bankLevel, z);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 3.2, 6), trunkMat);
      trunk.position.y = 1.6;
      trunk.castShadow = true;
      tree.add(trunk);

      const crown1 = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.4, 7), foliageMat);
      crown1.position.y = 4.2;
      crown1.castShadow = true;
      tree.add(crown1);

      const crown2 = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.5, 7), foliageMat);
      crown2.position.y = 5.8;
      crown2.castShadow = true;
      tree.add(crown2);

      scene.add(tree);
      this.obstacles.push({ x, z, radius: 0.72 });

      if (i % 2 === 0) {
        const rockRadius = 0.9 + (i % 3) * 0.25;
        const rx = x * 0.84;
        const rz = z * 0.84;
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(rockRadius, 0),
          rockMat
        );
        rock.position.set(rx, this.bankLevel + 0.25, rz);
        rock.castShadow = true;
        rock.receiveShadow = true;
        scene.add(rock);
        this.obstacles.push({ x: rx, z: rz, radius: rockRadius * 0.85 });
      }
    }
  }
}

export class DuckMeshBuilder {
  private static readonly loader = new GLTFLoader();
  private static templatePromise: Promise<THREE.Group> | null = null;
  private static readonly propCache = new Map<string, Promise<THREE.Group>>();

  /**
   * Flyweight Pattern: chi tai file duck.glb DUNG 1 LAN lam mau goc,
   * sau do nhan ban (SkeletonUtils.clone) cho Player & 14 con vit NPC
   * dung chung Geometry/Texture de tiet kiem RAM va giu 60 FPS muot.
   */
  public static async loadDuckModel(url = '/assets/models/duck.glb'): Promise<THREE.Group> {
    if (!this.templatePromise) {
      this.templatePromise = this.loadTemplate(url);
    }
    const template = await this.templatePromise;
    return SkeletonUtils.clone(template) as THREE.Group;
  }

  private static async loadTemplate(url: string): Promise<THREE.Group> {
    const gltf = await this.loader.loadAsync(url);
    const model = gltf.scene;

    // Bat do bong (shadow) va DoubleSide de che kin cac khe nho khi giam luoi AI
    model.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of materials) {
          mat.side = THREE.DoubleSide;
        }
      }
    });

    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = 1.4 / maxDim;
    model.scale.setScalar(scale);

    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = scaledBox.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaledBox.min.y;

    // Chuan hoa huong mat mo vit luon quay ve truc -Z (huong forward chuan cua Three.js)
    model.rotation.y = Math.PI;

    const wrapper = new THREE.Group();
    wrapper.add(model);
    return wrapper;
  }

  /**
   * Flyweight cache cho dao cu (sung luc, kinh ram): tai 1 lan, clone cho Player & cac Bot.
   */
  public static async loadPropModel(url: string, targetSize: number): Promise<THREE.Group> {
    const cacheKey = `${url}@${targetSize}`;
    let promise = this.propCache.get(cacheKey);
    if (!promise) {
      promise = this.loadPropTemplate(url, targetSize);
      this.propCache.set(cacheKey, promise);
    }
    const template = await promise;
    return template.clone(true);
  }

  private static async loadPropTemplate(url: string, targetSize: number): Promise<THREE.Group> {
    const gltf = await this.loader.loadAsync(url);
    const model = gltf.scene;

    model.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of materials) {
          mat.side = THREE.DoubleSide;
        }
      }
    });

    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    model.scale.setScalar(targetSize / maxDim);

    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = scaledBox.getCenter(new THREE.Vector3());
    model.position.sub(center);

    const wrapper = new THREE.Group();
    wrapper.add(model);
    return wrapper;
  }
}
