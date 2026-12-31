import * as THREE from 'three';
import type { StepSurface } from '../audio/SoundManager';
import type { DuckRigController } from '../render/DuckRigController';
import type { SwampMapBuilder } from '../render/SceneBuilders';
import type { DuckState, HotbarSlot } from './types';

export interface PlayerActionCallbacks {
  onQuack: () => void;
  onPeck: () => void;
  onSplash: () => void;
  onDive: () => void;
  onStep: (surface: StepSurface) => void;
  onShoot: () => void;
  onReload: () => void;
  onThrowBomb: () => void;
}

/**
 * [PHAN VUNG: CORE - PlayerController]
 * Buoc 5: Dieu khien di/boi + gia dang (Q/E/F) + Hotbar 4 o:
 * - 1: Revolver (6/6, R nap dan, chuot trai ban)
 * - 2: Binoculars (chuot trai/phai bat zoom 4.0x)
 * - 3: Bread Bomb (chuot trai nem ra ao du vit NPC)
 * - 4: Disguise Mode (cat vu khi)
 */
export class PlayerController {
  public x = 0;
  public y = 0;
  public z = 18.0;
  public vx = 0;
  public vy = 0;
  public vz = 0;
  public yaw = 0;

  public hp = 100;
  public readonly maxHp = 100;
  public stamina = 100;
  public ammo = 6;
  public readonly maxAmmo = 6;
  public breadBombs = 3;
  public activeSlot: HotbarSlot = 4; // Bat dau o che do gia dang
  public revealedTimer = 0;
  public shootCooldown = 0;
  public reloadTimer = 0;
  public recoilAmount = 0;
  public isZooming = false;

  public inWater = false;
  public isDiving = false;
  public state: DuckState = 'IDLE';
  public horizontalSpeed = 0;

  private cameraYaw = 0;
  private cameraPitch = 0.25;
  private isPointerLocked = false;
  private isGrounded = true;
  private walkPhase = 0;
  private lastStepIndex = 0;
  private squashY = 1;
  private smoothTurn = 0;
  private actionTimer = 0;
  private actionDuration = 0.45;
  private activeAction: 'QUACK' | 'PECK' | null = null;
  private cameraInitialized = false;
  private readonly keys = new Set<string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly map: SwampMapBuilder,
    private readonly callbacks: PlayerActionCallbacks
  ) {
    this.y = this.map.getGroundHeight(this.x, this.z);
    this.inWater = this.map.isPointInWater(this.x, this.z);
    this.bindInputEvents();
  }

  public isLocked(): boolean {
    return this.isPointerLocked;
  }

  public isArmed(): boolean {
    return this.activeSlot === 1 || this.activeSlot === 3;
  }

  public selectSlot(slot: HotbarSlot): void {
    this.activeSlot = slot;
    if (slot !== 2) {
      this.isZooming = false;
    }
    if (this.isArmed()) {
      this.revealedTimer = Math.max(this.revealedTimer, 2.5);
    }
  }

  public respawnOnDock(): void {
    this.x = 0;
    this.z = 18.0;
    this.y = this.map.getGroundHeight(this.x, this.z);
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.hp = this.maxHp;
    this.stamina = 100;
    this.ammo = this.maxAmmo;
    this.breadBombs = 3;
    this.revealedTimer = 0;
    this.activeSlot = 4;
    this.isZooming = false;
  }

  private bindInputEvents(): void {
    this.canvas.addEventListener('click', () => {
      if (document.pointerLockElement !== this.canvas) {
        Promise.resolve(this.canvas.requestPointerLock?.()).catch(() => {});
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
      if (!this.isPointerLocked) {
        this.isZooming = false;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPointerLocked) return;
      const sensitivity = this.isZooming ? 0.0009 : 0.0024;
      this.cameraYaw -= e.movementX * sensitivity;
      this.cameraPitch = Math.max(
        -0.2,
        Math.min(0.85, this.cameraPitch + e.movementY * sensitivity)
      );
    });

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);

      if (e.code === 'Digit1') this.selectSlot(1);
      if (e.code === 'Digit2') this.selectSlot(2);
      if (e.code === 'Digit3') this.selectSlot(3);
      if (e.code === 'Digit4') this.selectSlot(4);

      if (e.code === 'KeyR' && this.activeSlot === 1) {
        this.tryStartReload();
      }

      if (e.code === 'Space' && this.isGrounded && !this.isDiving) {
        this.vy = 5.8;
        this.isGrounded = false;
        this.squashY = 1.18;
      }

      if (e.code === 'KeyQ' && !this.isDiving) {
        this.activeAction = 'QUACK';
        this.actionDuration = 0.45;
        this.actionTimer = 0.45;
        this.callbacks.onQuack();
      }

      if (e.code === 'KeyF' && !this.isDiving) {
        this.activeAction = 'PECK';
        this.actionDuration = 0.5;
        this.actionTimer = 0.5;
        this.callbacks.onPeck();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('mousedown', (e) => {
      if (!this.isPointerLocked) return;

      if (this.activeSlot === 1 && e.button === 0) {
        this.tryFireRevolver();
      } else if (this.activeSlot === 2 && (e.button === 0 || e.button === 2)) {
        this.isZooming = !this.isZooming;
      } else if (this.activeSlot === 3 && e.button === 0) {
        this.tryThrowBomb();
      }
    });

    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  public tryFireRevolver(): void {
    if (this.shootCooldown > 0 || this.reloadTimer > 0) return;
    if (this.ammo <= 0) {
      this.tryStartReload();
      return;
    }
    this.ammo--;
    this.shootCooldown = 0.42;
    this.revealedTimer = Math.max(this.revealedTimer, 5.5);
    // Hieu ung giat sung + giat nhe camera & than vit
    this.recoilAmount = 1.0;
    this.cameraPitch = Math.max(-0.2, this.cameraPitch - 0.032);
    this.callbacks.onShoot();
  }

  private tryStartReload(): void {
    if (this.reloadTimer > 0 || this.ammo === this.maxAmmo) return;
    this.reloadTimer = 1.2;
    this.callbacks.onReload();
  }

  private tryThrowBomb(): void {
    if (this.breadBombs <= 0) return;
    this.breadBombs--;
    this.revealedTimer = Math.max(this.revealedTimer, 4.0);
    this.callbacks.onThrowBomb();
  }

  public update(
    dt: number,
    elapsedTime: number,
    duckMesh: THREE.Group | null,
    rig: DuckRigController | null
  ): void {
    // 0. Cap nhat cooldown vu khi, do giat & REVEALED!
    this.shootCooldown = Math.max(0, this.shootCooldown - dt);
    this.revealedTimer = Math.max(0, this.revealedTimer - dt);
    this.recoilAmount = Math.max(0, this.recoilAmount - dt * 5.2);
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.ammo = this.maxAmmo;
      }
    }

    // 1. Doc huong tu WASD
    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;

    let targetVx = 0;
    let targetVz = 0;
    let rawTurn = 0;
    const isAimingMode = this.activeSlot === 1 || this.isZooming;

    if (forward !== 0 || strafe !== 0) {
      const len = Math.hypot(forward, strafe);
      const normFwd = forward / len;
      const normStrafe = strafe / len;

      const sinY = Math.sin(this.cameraYaw);
      const cosY = Math.cos(this.cameraYaw);
      const wishX = -sinY * normFwd + cosY * normStrafe;
      const wishZ = -cosY * normFwd - sinY * normStrafe;

      const baseSpeed = this.isDiving ? 3.8 : this.inWater ? 5.0 : 5.6;

      if (isAimingMode) {
        // Khi dang cam sung / ong nhom: di lui (S) & strafe (A/D) truc tiep theo huong camera
        const backpedalScale = normFwd < 0 ? 0.85 : 1.0;
        targetVx = wishX * baseSpeed * backpedalScale;
        targetVz = wishZ * baseSpeed * backpedalScale;
      } else {
        // Khi dang gia dang: xoay huong mo vit muot theo huong re kieu chim that
        const targetYaw = Math.atan2(-wishX, -wishZ);
        const angleDiff = this.shortestAngle(this.yaw, targetYaw);
        rawTurn = Math.max(-1, Math.min(1, angleDiff * 1.4));

        const turnSpeed = this.inWater ? 8.5 : 14.0;
        this.yaw += angleDiff * (1 - Math.exp(-turnSpeed * dt));

        const alignment = Math.max(0.28, Math.cos(angleDiff));
        const maxSpeed = baseSpeed * alignment;
        targetVx = -Math.sin(this.yaw) * maxSpeed;
        targetVz = -Math.cos(this.yaw) * maxSpeed;
      }
    }

    // Khi cam sung hoac zoom ong nhom -> quay huong vit thang theo tam ngam camera
    if (isAimingMode) {
      const aimDiff = this.shortestAngle(this.yaw, this.cameraYaw);
      this.yaw += aimDiff * (1 - Math.exp(-18 * dt));
    }

    // 2. Gia toc & ma sat muot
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

    // 3. Kiem tra nuoc, lan (E) & Stamina
    const wasInWater = this.inWater;
    this.inWater = this.map.isPointInWater(this.x, this.z);
    if (this.inWater && !wasInWater) {
      this.callbacks.onSplash();
    }

    const wantsDive = this.keys.has('KeyE') && this.inWater && this.stamina > (this.isDiving ? 1 : 12);
    if (wantsDive && !this.isDiving) {
      this.callbacks.onDive();
    }
    this.isDiving = wantsDive;

    if (this.isDiving) {
      this.stamina = Math.max(0, this.stamina - 30 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 18 * dt);
    }

    // 4. Trong luc nhay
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

    // 5. Cap nhat hanh dong gia dang & trang thai
    let actionProgress = 0;
    if (this.actionTimer > 0) {
      this.actionTimer -= dt;
      actionProgress = 1 - Math.max(0, this.actionTimer / this.actionDuration);
      if (this.actionTimer <= 0) {
        this.activeAction = null;
      }
    }

    if (this.isDiving) {
      this.state = 'DIVE';
    } else if (this.activeAction) {
      this.state = this.activeAction;
    } else if (this.horizontalSpeed > 0.3) {
      this.state = this.inWater ? 'SWIM' : 'WADDLE';
    } else {
      this.state = 'IDLE';
    }

    const speedRatio = Math.min(1, this.horizontalSpeed / 5.4);
    if (speedRatio > 0.08) {
      const cadence = this.inWater ? 7.5 : 12.5;
      this.walkPhase += dt * cadence * (0.45 + speedRatio * 0.75);

      const stepIndex = Math.floor(this.walkPhase / Math.PI);
      if (stepIndex !== this.lastStepIndex && (this.isGrounded || this.inWater) && !this.isDiving) {
        this.lastStepIndex = stepIndex;
        const surface: StepSurface = this.inWater
          ? 'WATER'
          : this.map.isOnDock(this.x, this.z)
            ? 'DOCK'
            : 'LAND';
        this.callbacks.onStep(surface);
      }
    }

    this.smoothTurn += (rawTurn - this.smoothTurn) * (1 - Math.exp(-10 * dt));
    this.squashY += (1 - this.squashY) * (1 - Math.exp(-12 * dt));

    // 6. Dieu khien bo xuong that
    if (rig) {
      rig.update(
        this.walkPhase,
        speedRatio,
        this.inWater,
        !this.isGrounded,
        this.smoothTurn,
        elapsedTime,
        this.state,
        actionProgress
      );
    }

    // 7. Ap dung vi tri & nghieng than
    if (duckMesh) {
      let visualOffsetY = 0;
      let targetRoll = -this.smoothTurn * 0.16 * speedRatio;
      let targetPitch = 0;

      if (this.isDiving) {
        visualOffsetY = -0.82;
        targetPitch = -0.3;
      } else if (this.inWater) {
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
      // Them do giat nguoc (recoil) khi ban sung
      const recoilPitch = this.recoilAmount * 0.22;
      duckMesh.rotation.x += (targetPitch + recoilPitch - duckMesh.rotation.x) * (1 - Math.exp(-18 * dt));

      const breath = this.state === 'IDLE' ? Math.sin(elapsedTime * 2.5) * 0.02 : 0;
      const scaleY = this.squashY + breath;
      const scaleXZ = 1 / Math.sqrt(Math.max(0.5, scaleY));
      duckMesh.scale.set(scaleXZ, scaleY, scaleXZ);
    }
  }

  public updateCamera(camera: THREE.PerspectiveCamera, dt: number): void {
    // Chuyen muot FOV khi bat/tat ong nhom 4.0x
    const targetFov = this.isZooming ? 18 : 62;
    if (Math.abs(camera.fov - targetFov) > 0.15) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-14 * dt));
      camera.updateProjectionMatrix();
    }

    const targetY = this.y + (this.isDiving ? 0.65 : 1.25);
    const lookDir = new THREE.Vector3(
      -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
      -Math.sin(this.cameraPitch),
      -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch)
    );

    if (this.isZooming) {
      // Goc nhin thu nhat qua ong nhom 4.0x
      camera.position.set(this.x, targetY + 0.15, this.z);
      camera.lookAt(
        this.x + lookDir.x * 20,
        targetY + 0.15 + lookDir.y * 20,
        this.z + lookDir.z * 20
      );
      return;
    }

    const dist = 5.4;
    const rightOffset = new THREE.Vector3(
      Math.cos(this.cameraYaw),
      0,
      -Math.sin(this.cameraYaw)
    ).multiplyScalar(0.55);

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
      this.x + lookDir.x * 14 + rightOffset.x * 0.35,
      targetY + lookDir.y * 14,
      this.z + lookDir.z * 14 + rightOffset.z * 0.35
    );
  }

  private shortestAngle(a: number, b: number): number {
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }
}
