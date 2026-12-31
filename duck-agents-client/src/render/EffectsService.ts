import * as THREE from 'three';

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

/**
 * [PHAN VUNG: RENDER - EffectsService]
 * Quan ly toan bo hieu ung hinh anh ngan han (SRP / SOLID):
 * - Vong song nuoc, vong quac, song no luu dan
 * - Tia dan (Bullet Tracer)
 * - Cum khoi sung (Smoke Puff)
 */
export class EffectsService {
  private readonly rings: RingEffect[] = [];
  private readonly tracers: BulletTracer[] = [];
  private readonly smokePuffs: SmokePuff[] = [];

  private readonly ringGeo = new THREE.RingGeometry(0.28, 0.38, 18);
  private readonly smokeGeo = new THREE.DodecahedronGeometry(0.12, 0);

  constructor(private readonly scene: THREE.Scene) {}

  public spawnRing(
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

  public spawnTracer(from: THREE.Vector3, to: THREE.Vector3, colorHex: number): void {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.14 });
  }

  public spawnGunSmoke(origin: THREE.Vector3): void {
    for (let s = 0; s < 2; s++) {
      const smokeMat = new THREE.MeshBasicMaterial({
        color: 0xe5e7eb,
        transparent: true,
        opacity: 0.65,
      });
      const puff = new THREE.Mesh(this.smokeGeo, smokeMat);
      puff.position.set(
        origin.x + (Math.random() - 0.5) * 0.12,
        origin.y + (Math.random() - 0.5) * 0.08,
        origin.z + (Math.random() - 0.5) * 0.12
      );
      this.scene.add(puff);
      this.smokePuffs.push({ mesh: puff, vy: 1.1 + s * 0.5, age: 0, maxAge: 0.45 });
    }
  }

  public update(dt: number): void {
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
}
