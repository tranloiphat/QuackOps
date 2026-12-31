/**
 * [PHAN VUNG: CORE - Types & Game Models]
 * Chua cac interface/enum dinh nghia du lieu thuan (khong dinh Three.js hay DOM).
 * Tuong duong package `model/` hoac `dto/` trong Java.
 */

export type DuckRole = 'PLAYER' | 'AGENT_BOT' | 'NPC';

export type DuckState = 'IDLE' | 'WADDLE' | 'SWIM' | 'DIVE' | 'PECK' | 'QUACK' | 'DEAD';

export type HotbarSlot = 1 | 2 | 3 | 4;

export interface DuckData {
  id: string;
  name: string;
  role: DuckRole;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  stamina: number;
  state: DuckState;
  isArmed: boolean;
  revealedTimer: number;
}
