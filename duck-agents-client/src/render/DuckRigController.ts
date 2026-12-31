import * as THREE from 'three';

interface RigBone {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  // Cac truc Pitch (ngang X), Yaw (doc Y), Roll (truoc Z) tinh chinh xac theo local space cua tung xuong
  localRight: THREE.Vector3;
  localUp: THREE.Vector3;
  localForward: THREE.Vector3;
}

/**
 * [PHAN VUNG: RENDER - DuckRigController]
 * Dieu khien truc tiep cac khop xuong that (Skeletal Rig) tu file duck.glb cua Tripo:
 * - L_Thigh / R_Thigh, L_Calf / R_Calf, L_Foot / R_Foot: 2 chan buoc so le & co goi
 * - L_Upperarm / R_Upperarm: 2 canh dap nhe khi nhay / di nhanh
 * - Head / Spine01: dau gat gu theo nhip buoc + ngoai nhin huong re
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

      // Chuyen truc Right/Up/Forward cua nhan vat sang khong gian local cua tung khop xuong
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

  public update(
    walkPhase: number,
    speedRatio: number,
    inWater: boolean,
    airborne: boolean,
    turnAmount: number,
    elapsedTime: number
  ): void {
    const stride = Math.sin(walkPhase);
    const strideOpp = Math.sin(walkPhase + Math.PI);

    // 1. Hai chan buoc so le (L_Thigh / R_Thigh + co goi L_Calf / R_Calf)
    const hipSwing = (inWater ? 0.55 : 0.48) * speedRatio;
    const leftHipAngle = airborne ? 0.25 : stride * hipSwing;
    const rightHipAngle = airborne ? 0.25 : strideOpp * hipSwing;

    this.rotateBone('L_Thigh', leftHipAngle, 0, 0);
    this.rotateBone('R_Thigh', rightHipAngle, 0, 0);

    // Co dau goi khi chan nhac len buoc toi
    const leftKnee = airborne ? -0.4 : -Math.max(0, Math.cos(walkPhase)) * 0.45 * speedRatio;
    const rightKnee = airborne ? -0.4 : -Math.max(0, Math.cos(walkPhase + Math.PI)) * 0.45 * speedRatio;
    this.rotateBone('L_Calf', leftKnee, 0, 0);
    this.rotateBone('R_Calf', rightKnee, 0, 0);

    // Ban chan nhip nhe theo buoc
    this.rotateBone('L_Foot', -leftHipAngle * 0.35, 0, 0);
    this.rotateBone('R_Foot', -rightHipAngle * 0.35, 0, 0);

    // 2. Hai canh (L_Upperarm / R_Upperarm) — xoe va dap khi nhay hoac di nhanh
    const wingFlap = airborne
      ? 0.65 + Math.sin(elapsedTime * 22) * 0.38
      : Math.abs(stride) * 0.14 * speedRatio + 0.04;
    this.rotateBone('L_Upperarm', 0, 0, -wingFlap);
    this.rotateBone('R_Upperarm', 0, 0, wingFlap);

    // 3. Dau (Head) — gat gu theo nhip buoc + ngoai nhin theo huong re
    const headPitch =
      Math.sin(walkPhase * 2) * 0.12 * speedRatio * (inWater ? 0.5 : 1) +
      Math.sin(elapsedTime * 2.4) * 0.03 * (1 - speedRatio);
    const headYaw = Math.max(-0.45, Math.min(0.45, turnAmount * 0.55));
    this.rotateBone('Head', headPitch, headYaw, 0);

    // 4. Than (Spine01) — nghieng nhe ve truoc khi chay/boi & tho nhe khi dung yen
    const spinePitch = -0.08 * speedRatio + Math.sin(elapsedTime * 2.4) * 0.02 * (1 - speedRatio);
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
