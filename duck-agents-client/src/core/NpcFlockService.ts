import * as THREE from 'three';
import { DuckRigController } from '../render/DuckRigController';
import { DuckMeshBuilder, SwampMapBuilder } from '../render/SceneBuilders';
import type { PlayerController } from './PlayerController';
import type { DuckState } from './types';

export interface NpcDuck {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  decisionTimer: number;
  actionTimer: number;
  actionDuration: number;
  quackReplyTimer: number;
  rippleTimer: number;
  walkPhase: number;
  inWater: boolean;
  state: DuckState;
  mesh: THREE.Group;
  rig: DuckRigController;
}

export interface BreadCrumbItem {
  x: number;
  z: number;
  baseY: number;
  collected: boolean;
  respawnTimer: number;
  mesh: THREE.Mesh;
}

/**
 * [PHAN VUNG: CORE - NpcFlockService]
 * Quan ly dan 14 con Vit NPC:
 * - State Pattern: IDLE / WADDLE / SWIM / PECK / QUACK
 * - Tao song nuoc khi boi (giong het Player de tra tron Social Deduction!)
 * - Soft Separation: day nhe nhau khi cham (khong di xuyen qua nguoi nhau)
 * - Quack-Back: cac con vit gan se quac dap lai khi Player bam Q
 */
export class NpcFlockService {
  public readonly npcs: NpcDuck[] = [];
  public readonly crumbs: BreadCrumbItem[] = [];

  public async spawnFlock(
    scene: THREE.Scene,
    map: SwampMapBuilder,
    count = 14
  ): Promise<void> {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.3;
      const dist = 4.5 + ((i * 5.3) % (map.pondRadius + 5));
      let x = Math.cos(angle) * dist;
      let z = Math.sin(angle) * dist;

      if (Math.hypot(x, z - 18) < 4) {
        z = -z;
      }

      const mesh = await DuckMeshBuilder.loadDuckModel('/assets/models/duck.glb');
      const rig = new DuckRigController();
      rig.attachToModel(mesh);
      scene.add(mesh);

      const inWater = map.isPointInWater(x, z);
      const y = map.getGroundHeight(x, z);

      this.npcs.push({
        id: `npc_${i}`,
        x,
        y,
        z,
        yaw: Math.random() * Math.PI * 2,
        targetX: x,
        targetZ: z,
        decisionTimer: 0.4 + Math.random() * 2.5,
        actionTimer: 0,
        actionDuration: 0.5,
        quackReplyTimer: -1,
        rippleTimer: Math.random() * 0.3,
        walkPhase: Math.random() * Math.PI * 2,
        inWater,
        state: 'IDLE',
        mesh,
        rig,
      });
    }
  }

  public spawnBreadCrumbs(scene: THREE.Scene, map: SwampMapBuilder, count = 16): void {
    const geo = new THREE.DodecahedronGeometry(0.22, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf6c453,
      roughness: 0.8,
      flatShading: true,
    });

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.15;
      const dist = 4 + ((i * 6.1) % (map.pondRadius - 2));
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const baseY = map.getGroundHeight(x, z) + 0.16;

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, baseY, z);
      mesh.castShadow = true;
      scene.add(mesh);

      this.crumbs.push({
        x,
        z,
        baseY,
        collected: false,
        respawnTimer: 0,
        mesh,
      });
    }
  }

  public tryCollectCrumb(playerX: number, playerZ: number): boolean {
    for (const c of this.crumbs) {
      if (c.collected) continue;
      if (Math.hypot(c.x - playerX, c.z - playerZ) <= 2.3) {
        c.collected = true;
        c.respawnTimer = 12;
        c.mesh.visible = false;
        return true;
      }
    }
    return false;
  }

  /**
   * Du cac con vit NPC o gan bu lai diem nem Luu dan banh mi!
   */
  public attractNearbyNpcs(bombX: number, bombZ: number): void {
    for (const npc of this.npcs) {
      const dist = Math.hypot(npc.x - bombX, npc.z - bombZ);
      if (dist < 15 && dist > 1.5) {
        npc.targetX = bombX + (Math.random() - 0.5) * 2.2;
        npc.targetZ = bombZ + (Math.random() - 0.5) * 2.2;
        npc.decisionTimer = 1.2;
        npc.actionTimer = 0;
      }
    }
  }

  /**
   * Khi Player bam Q quac, toi da 3 con vit NPC o gan (trong ban kinh 13 don vi)
   * se tre 0.25s - 0.75s roi quac dap lai!
   */
  public triggerNearbyQuackBack(playerX: number, playerZ: number): void {
    let responders = 0;
    for (const npc of this.npcs) {
      if (responders >= 3) break;
      const dist = Math.hypot(npc.x - playerX, npc.z - playerZ);
      if (dist < 13 && npc.quackReplyTimer < 0 && Math.random() < 0.7) {
        npc.quackReplyTimer = 0.25 + Math.random() * 0.5;
        responders++;
      }
    }
  }

  public update(
    dt: number,
    elapsedTime: number,
    map: SwampMapBuilder,
    player: PlayerController,
    onNpcQuack: (npc: NpcDuck) => void,
    onNpcRipple: (x: number, z: number) => void
  ): void {
    // 1. Cap nhat vun banh mi noi
    for (let i = 0; i < this.crumbs.length; i++) {
      const c = this.crumbs[i];
      if (c.collected) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.collected = false;
          c.mesh.visible = true;
        }
      } else {
        c.mesh.position.y = c.baseY + Math.sin(elapsedTime * 2.8 + i) * 0.05;
        c.mesh.rotation.y += dt * 1.1;
      }
    }

    // 2. Cap nhat hanh vi 14 con vit NPC
    for (const npc of this.npcs) {
      npc.decisionTimer -= dt;

      // Xu ly hen gio quac dap lai Player
      if (npc.quackReplyTimer > 0) {
        npc.quackReplyTimer -= dt;
        if (npc.quackReplyTimer <= 0) {
          npc.quackReplyTimer = -1;
          npc.state = 'QUACK';
          npc.actionDuration = 0.45;
          npc.actionTimer = 0.45;
          onNpcQuack(npc);
        }
      }

      if (npc.actionTimer > 0) {
        npc.actionTimer -= dt;
        const progress = 1 - Math.max(0, npc.actionTimer / npc.actionDuration);
        npc.rig.update(
          npc.walkPhase,
          0,
          npc.inWater,
          false,
          0,
          elapsedTime,
          npc.state,
          progress
        );
        this.applyTransform(npc, elapsedTime, 0);
        if (npc.actionTimer <= 0) {
          npc.state = 'IDLE';
        }
        continue;
      }

      if (npc.decisionTimer <= 0) {
        const roll = Math.random();
        if (roll < 0.24) {
          npc.state = 'PECK';
          npc.actionDuration = 0.55;
          npc.actionTimer = 0.55;
          npc.decisionTimer = 1.6 + Math.random() * 2.0;
          continue;
        }
        if (roll < 0.35) {
          npc.state = 'QUACK';
          npc.actionDuration = 0.45;
          npc.actionTimer = 0.45;
          npc.decisionTimer = 1.8 + Math.random() * 2.2;
          onNpcQuack(npc);
          continue;
        }
        if (roll < 0.52) {
          npc.state = 'IDLE';
          npc.decisionTimer = 1.4 + Math.random() * 2.4;
          continue;
        }

        const angle = Math.random() * Math.PI * 2;
        const radius = 3.0 + Math.random() * (map.pondRadius + 5.5);
        npc.targetX = Math.cos(angle) * radius;
        npc.targetZ = Math.sin(angle) * radius;
        npc.decisionTimer = 3.5 + Math.random() * 4.0;
      }

      const dx = npc.targetX - npc.x;
      const dz = npc.targetZ - npc.z;
      const dist = Math.hypot(dx, dz);

      let speedRatio = 0;
      let turnAmt = 0;

      if (dist > 0.8) {
        const targetYaw = Math.atan2(-dx, -dz);
        const angleDiff = this.shortestAngle(npc.yaw, targetYaw);
        turnAmt = Math.max(-1, Math.min(1, angleDiff * 1.3));
        npc.yaw += angleDiff * (1 - Math.exp(-5.5 * dt));

        const moveSpeed = npc.inWater ? 2.4 : 2.8;
        const alignment = Math.max(0.3, Math.cos(angleDiff));
        const step = Math.min(dist, moveSpeed * alignment * dt);

        const next = map.clampToMap(
          npc.x - Math.sin(npc.yaw) * step,
          npc.z - Math.cos(npc.yaw) * step
        );
        npc.x = next.x;
        npc.z = next.z;
        npc.inWater = map.isPointInWater(npc.x, npc.z);
        npc.y = map.getGroundHeight(npc.x, npc.z);
        npc.state = npc.inWater ? 'SWIM' : 'WADDLE';

        speedRatio = 0.65 * alignment;
        npc.walkPhase += dt * (npc.inWater ? 6.2 : 9.8);

        // Tao vong song nuoc khi NPC boi (giong het Player!)
        if (npc.inWater) {
          npc.rippleTimer -= dt;
          if (npc.rippleTimer <= 0) {
            npc.rippleTimer = 0.34;
            onNpcRipple(npc.x, npc.z);
          }
        }
      } else {
        npc.state = 'IDLE';
      }

      npc.rig.update(npc.walkPhase, speedRatio, npc.inWater, false, turnAmt, elapsedTime, npc.state, 0);
      this.applyTransform(npc, elapsedTime, speedRatio);
    }

    // 3. Soft Separation: chong di xuyen qua nhau (NPC vs NPC & Player vs NPC)
    this.resolveSoftSeparation(player, map);
  }

  private resolveSoftSeparation(player: PlayerController, map: SwampMapBuilder): void {
    const minDist = 1.15;

    // NPC vs NPC
    for (let i = 0; i < this.npcs.length; i++) {
      for (let j = i + 1; j < this.npcs.length; j++) {
        const a = this.npcs[i];
        const b = this.npcs[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.001 && dist < minDist) {
          const push = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
        }
      }
    }

    // Player vs NPC
    for (const npc of this.npcs) {
      const dx = npc.x - player.x;
      const dz = npc.z - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.001 && dist < minDist) {
        const push = minDist - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        // Day nhe ca 2 ben (NPC nhuong nhieu hon chut)
        const nextNpc = map.clampToMap(npc.x + nx * push * 0.7, npc.z + nz * push * 0.7);
        const nextPlayer = map.clampToMap(player.x - nx * push * 0.3, player.z - nz * push * 0.3);
        npc.x = nextNpc.x;
        npc.z = nextNpc.z;
        player.x = nextPlayer.x;
        player.z = nextPlayer.z;
      }
    }
  }

  private applyTransform(npc: NpcDuck, elapsedTime: number, speedRatio: number): void {
    const offsetY = npc.inWater
      ? -0.24 + Math.sin(elapsedTime * 3.2 + npc.walkPhase * 0.2) * 0.04
      : Math.abs(Math.sin(npc.walkPhase)) * 0.06 * speedRatio;

    npc.mesh.position.set(npc.x, npc.y + offsetY, npc.z);
    npc.mesh.rotation.y = npc.yaw;
    npc.mesh.rotation.z = Math.sin(npc.walkPhase) * 0.08 * speedRatio;
  }

  private shortestAngle(a: number, b: number): number {
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }
}
