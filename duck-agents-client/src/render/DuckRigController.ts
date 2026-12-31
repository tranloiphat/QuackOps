import * as THREE from 'three';
import type { DuckState } from '../core/types';

interface RigBone {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  localRight: THREE.Vector3;
  localUp: THREE.Vector3;
  localForward: THREE.Vector3;
}

/**
 * [PHAN VUNG: RENDER - DuckRigController]
 * Dieu khien truc tiep cac khop xuong that (Skeletal Rig) tu file duck.glb:
 * - Di / Boi: 2 chan buoc so le & co goi
 * - PECK (F): cui dau & than mo xuong dat/mat nuoc
 * - QUACK (Q): ngua dau keu & xoe canh nhe
 * - DIVE (E): chui dau lan xuong nuoc
 */
export class DuckRigController {
  private readonly bones = new Map<string, RigBone>();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpQuat2 = new THREE.Quaternion();

  public attachToModel(root: THREE.Object3D): void {
    this.bones.clear();
    root.updateMatrixWorld(true);

    const worldRight = new THREE.Vector3(1, 0, 0);
    const worldUp = new THREE.Vector3(0, 1, 0);
    const worldForward = new THREE.Vector3(0, 0, -1);

    const wantedNames = new Set([
      'L_Thigh',
      'R_Thigh',
      'L_Calf',
      'R_Calf',
      'L_Foot',
      'R_Foot',
      'L_Upperarm',
      'R_Upperarm',
      'Head',
      'Spine01',
      'Spine02',
    ]);

    root.traverse((obj) => {
      if (!wantedNames.has(obj.name)) return;

      const worldQuat = new THREE.Quaternion();
      obj.getWorldQuaternion(worldQuat);
      const invWorldQuat = worldQuat.clone().invert();

      this.bones.set(obj.name, {
        bone: obj,
        restQuat: obj.quaternion.clone(),
        localRight: worldRight.clone().applyQuaternion(invWorldQuat).normalize(),
        localUp: worldUp.clone().applyQuaternion(invWorldQuat).normalize(),
        localForward: worldForward.clone().applyQuaternion(invWorldQuat).normalize(),
      });
    });
  }

  public getBone(name: string): THREE.Object3D | null {
    return this.bones.get(name)?.bone ?? null;
  }

  public resetToRestPose(): void {
    for (const entry of this.bones.values()) {
      entry.bone.quaternion.copy(entry.restQuat);
    }
  }

  public update(
    walkPhase: number,
    speedRatio: number,
    inWater: boolean,
    airborne: boolean,
    turnAmount: number,
    elapsedTime: number,
    state: DuckState = 'IDLE',
    actionProgress = 0
  ): void {
    const stride = Math.sin(walkPhase);
    const strideOpp = Math.sin(walkPhase + Math.PI);

    // 1. Hai chan buoc so le (L_Thigh / R_Thigh + co goi L_Calf / R_Calf)
    const hipSwing = (inWater ? 0.55 : 0.48) * speedRatio;
    const leftHipAngle = airborne ? 0.25 : stride * hipSwing;
    const rightHipAngle = airborne ? 0.25 : strideOpp * hipSwing;

    this.rotateBone('L_Thigh', leftHipAngle, 0, 0);
    this.rotateBone('R_Thigh', rightHipAngle, 0, 0);

    const leftKnee = airborne ? -0.4 : -Math.max(0, Math.cos(walkPhase)) * 0.45 * speedRatio;
    const rightKnee = airborne ? -0.4 : -Math.max(0, Math.cos(walkPhase + Math.PI)) * 0.45 * speedRatio;
    this.rotateBone('L_Calf', leftKnee, 0, 0);
    this.rotateBone('R_Calf', rightKnee, 0, 0);

    this.rotateBone('L_Foot', -leftHipAngle * 0.35, 0, 0);
    this.rotateBone('R_Foot', -rightHipAngle * 0.35, 0, 0);

    // 2. Hai canh (L_Upperarm / R_Upperarm)
    const quackFlare = state === 'QUACK' ? Math.sin(actionProgress * Math.PI) * 0.38 : 0;
    const wingFlap = airborne
      ? 0.65 + Math.sin(elapsedTime * 22) * 0.38
      : Math.abs(stride) * 0.14 * speedRatio + 0.04 + quackFlare;
    this.rotateBone('L_Upperarm', 0, 0, -wingFlap);
    this.rotateBone('R_Upperarm', 0, 0, wingFlap);

    // 3. Dau (Head) + Than (Spine01) theo hanh dong gia dang
    let headPitch =
      Math.sin(walkPhase * 2) * 0.12 * speedRatio * (inWater ? 0.5 : 1) +
      Math.sin(elapsedTime * 2.4) * 0.03 * (1 - speedRatio);
    let spinePitch = -0.08 * speedRatio + Math.sin(elapsedTime * 2.4) * 0.02 * (1 - speedRatio);

    if (state === 'PECK') {
      const peckWave = Math.sin(actionProgress * Math.PI);
      headPitch -= peckWave * 0.72;
      spinePitch -= peckWave * 0.42;
    } else if (state === 'QUACK') {
      const quackWave = Math.sin(actionProgress * Math.PI);
      headPitch += quackWave * 0.38;
      spinePitch += quackWave * 0.12;
    } else if (state === 'DIVE') {
      headPitch -= 0.45;
      spinePitch -= 0.3;
    }

    const headYaw = Math.max(-0.45, Math.min(0.45, turnAmount * 0.55));
    this.rotateBone('Head', headPitch, headYaw, 0);

    const spineRoll = stride * 0.06 * speedRatio;
    this.rotateBone('Spine01', spinePitch, 0, spineRoll);
  }

  private rotateBone(name: string, pitch: number, yaw: number, roll: number): void {
    const entry = this.bones.get(name);
    if (!entry) return;

    entry.bone.quaternion.copy(entry.restQuat);

    if (pitch !== 0) {
      this.tmpQuat.setFromAxisAngle(entry.localRight, pitch);
      entry.bone.quaternion.multiply(this.tmpQuat);
    }
    if (yaw !== 0) {
      this.tmpQuat2.setFromAxisAngle(entry.localUp, yaw);
      entry.bone.quaternion.multiply(this.tmpQuat2);
    }
    if (roll !== 0) {
      this.tmpQuat.setFromAxisAngle(entry.localForward, roll);
      entry.bone.quaternion.multiply(this.tmpQuat);
    }
  }
}
