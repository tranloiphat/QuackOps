import * as THREE from 'three';
import type { DuckRigController } from '../render/DuckRigController';
import type { SwampMapBuilder } from '../render/SceneBuilders';
import type { DuckState } from './types';

/**
 * [PHAN VUNG: CORE - PlayerController]
 * Dieu khien vit tu nhien kieu chim/vit that:
 * - Di theo huong mo vit (co ban kinh re muot + banking nghieng vao cua, khong truot ngang kieu robot)
 * - Dieu khien DuckAnimator (2 chan buoc so le, dau gat gu + ngoai nhin huong re, canh xoe)
 * - Camera goc nhin thu 3 bam muot
 */
export class PlayerController {
  public x = 0;
  public y = 0;
  public z = 18.0;
  public vx = 0;
  public vy = 0;
  public vz = 0;
  public yaw = 0;
  public inWater = false;
  public state: DuckState = 'IDLE';
  public horizontalSpeed = 0;

  private cameraYaw = 0;
  private cameraPitch = 0.28;
  private isPointerLocked = false;
  private isGrounded = true;
  private walkPhase = 0;
  private squashY = 1;
  private smoothTurn = 0;
  private cameraInitialized = false;
  private readonly keys = new Set<string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly map: SwampMapBuilder
  ) {
    this.y = this.map.getGroundHeight(this.x, this.z);
    this.inWater = this.map.isPointInWater(this.x, this.z);
    this.bindInputEvents();
  }

  public isLocked(): boolean {
    return this.isPointerLocked;
  }

  private bindInputEvents(): void {
    this.canvas.addEventListener('click', () => {
      if (document.pointerLockElement !== this.canvas) {
        this.canvas.requestPointerLock?.();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPointerLocked) return;
      const sensitivity = 0.0024;
      this.cameraYaw -= e.movementX * sensitivity;
      this.cameraPitch = Math.max(
        -0.15,
        Math.min(0.85, this.cameraPitch + e.movementY * sensitivity)
      );
    });

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);

      if (e.code === 'Space' && this.isGrounded) {
        this.vy = 5.8;
        this.isGrounded = false;
        this.squashY = 1.18;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  public update(
    dt: number,
    elapsedTime: number,
    duckMesh: THREE.Group | null,
    rig: DuckRigController | null
  ): void {
    // 1. Doc huong mong muon tu WASD theo goc nhin camera
    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;

    let targetVx = 0;
    let targetVz = 0;
    let rawTurn = 0;

    if (forward !== 0 || strafe !== 0) {
      const len = Math.hypot(forward, strafe);
      forward /= len;
      strafe /= len;

      const sinY = Math.sin(this.cameraYaw);
      const cosY = Math.cos(this.cameraYaw);
      const wishX = -sinY * forward + cosY * strafe;
      const wishZ = -cosY * forward - sinY * strafe;

      // Xoay muot than vit ve huong muon di
      const targetYaw = Math.atan2(-wishX, -wishZ);
      const angleDiff = this.shortestAngle(this.yaw, targetYaw);
      rawTurn = Math.max(-1, Math.min(1, angleDiff * 1.4));

      const turnSpeed = this.inWater ? 8.5 : 14.0;
      this.yaw += angleDiff * (1 - Math.exp(-turnSpeed * dt));

      // CHONG TRUOT KIEU ROBOT:
      // Vit tien theo huong mo dang quay + giam toc nhe khi dang xoay vong gap
      const alignment = Math.max(0.28, Math.cos(angleDiff));
      const maxSpeed = (this.inWater ? 5.0 : 5.6) * alignment;
      const headingX = -Math.sin(this.yaw);
      const headingZ = -Math.cos(this.yaw);

      targetVx = headingX * maxSpeed;
      targetVz = headingZ * maxSpeed;
    }

    // 2. Gia toc & ma sat muot (duoi nuoc truot em, tren bo bam chan hon)
    const accel = this.inWater ? 5.2 : 11.0;
    const blend = 1 - Math.exp(-accel * dt);
    this.vx += (targetVx - this.vx) * blend;
    this.vz += (targetVz - this.vz) * blend;

    this.horizontalSpeed = Math.hypot(this.vx, this.vz);
    if (this.horizontalSpeed > 0.04) {
      const clamped = this.map.clampToMap(
        this.x + this.vx * dt,
        this.z + this.vz * dt
      );
      this.x = clamped.x;
      this.z = clamped.z;
    }

    // 3. Dia hinh (bo / cau / ao) & trong luc nhay
    this.inWater = this.map.isPointInWater(this.x, this.z);
    const groundY = this.map.getGroundHeight(this.x, this.z);

    const wasGrounded = this.isGrounded;
    this.vy -= 16.0 * dt;
    this.y += this.vy * dt;

    if (this.y <= groundY) {
      this.y = groundY;
      this.vy = 0;
      this.isGrounded = true;
      if (!wasGrounded) {
        this.squashY = 0.85;
      }
    } else {
      this.isGrounded = false;
    }

    // 4. Cap nhat trang thai & nhip buoc chan (walkPhase ty le thuan voi toc do thuc)
    if (this.horizontalSpeed > 0.3) {
      this.state = this.inWater ? 'SWIM' : 'WADDLE';
    } else {
      this.state = 'IDLE';
    }

    const speedRatio = Math.min(1, this.horizontalSpeed / 5.4);
    if (speedRatio > 0.05) {
      const cadence = this.inWater ? 7.5 : 12.5;
      this.walkPhase += dt * cadence * (0.45 + speedRatio * 0.75);
    }

    this.smoothTurn += (rawTurn - this.smoothTurn) * (1 - Math.exp(-10 * dt));
    this.squashY += (1 - this.squashY) * (1 - Math.exp(-12 * dt));

    // 5. Dieu khien cac khop xuong that cua con vit (DuckRigController)
    if (rig) {
      rig.update(
        this.walkPhase,
        speedRatio,
        this.inWater,
        !this.isGrounded,
        this.smoothTurn,
        elapsedTime
      );
    }

    // 6. Ap dung chuyen dong than vit (lac lach bach + nghieng vao cua banking)
    if (duckMesh) {
      let visualOffsetY = 0;
      let targetRoll = -this.smoothTurn * 0.16 * speedRatio; // Banking nghieng vao cua
      let targetPitch = 0;

      if (this.inWater) {
        visualOffsetY = -0.24 + Math.sin(elapsedTime * 3.4) * 0.04;
        targetRoll += Math.sin(this.walkPhase) * 0.05 * speedRatio;
        targetPitch = -0.07 * speedRatio;
      } else if (this.state === 'WADDLE' && this.isGrounded) {
        visualOffsetY = Math.abs(Math.sin(this.walkPhase)) * 0.09 * speedRatio;
        targetRoll += Math.sin(this.walkPhase) * 0.11 * speedRatio;
        targetPitch = -0.05 * speedRatio;
      }

      duckMesh.position.set(this.x, this.y + visualOffsetY, this.z);
      duckMesh.rotation.y = this.yaw;
      duckMesh.rotation.z += (targetRoll - duckMesh.rotation.z) * (1 - Math.exp(-14 * dt));
      duckMesh.rotation.x += (targetPitch - duckMesh.rotation.x) * (1 - Math.exp(-14 * dt));

      const breath = this.state === 'IDLE' ? Math.sin(elapsedTime * 2.5) * 0.02 : 0;
      const scaleY = this.squashY + breath;
      const scaleXZ = 1 / Math.sqrt(Math.max(0.5, scaleY));
      duckMesh.scale.set(scaleXZ, scaleY, scaleXZ);
    }
  }

  public updateCamera(camera: THREE.PerspectiveCamera, dt: number): void {
    const targetY = this.y + 1.25;
    const lookDir = new THREE.Vector3(
      -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
      -Math.sin(this.cameraPitch),
      -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch)
    );

    const dist = 5.4;
    const rightOffset = new THREE.Vector3(
      Math.cos(this.cameraYaw),
      0,
      -Math.sin(this.cameraYaw)
    ).multiplyScalar(0.45);

    const desiredPos = new THREE.Vector3(
      this.x - lookDir.x * dist + rightOffset.x,
      Math.max(1.2, targetY - lookDir.y * dist + 1.0),
      this.z - lookDir.z * dist + rightOffset.z
    );

    if (!this.cameraInitialized) {
      camera.position.copy(desiredPos);
      this.cameraInitialized = true;
    } else {
      camera.position.lerp(desiredPos, 1 - Math.exp(-11 * dt));
    }

    camera.lookAt(
      this.x + lookDir.x * 12 + rightOffset.x * 0.3,
      targetY + lookDir.y * 12,
      this.z + lookDir.z * 12 + rightOffset.z * 0.3
    );
  }

  private shortestAngle(a: number, b: number): number {
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }
}
