import type { PlayerController } from '../core/PlayerController';

/**
 * [PHAN VUNG: UI - HUD Controller]
 * Cap nhat giao dien HTML/CSS (Buoc 3: hien thi State, Surface, Toa do & goi y khoa chuot).
 */
export class HudController {
  private readonly stateEl = document.getElementById('hud-state');
  private readonly surfaceEl = document.getElementById('hud-surface');
  private readonly posEl = document.getElementById('hud-pos');
  private readonly lockHintEl = document.getElementById('lock-hint');

  public updateMovementHud(player: PlayerController): void {
    if (this.stateEl) {
      this.stateEl.textContent = player.state;
    }
    if (this.surfaceEl) {
      this.surfaceEl.textContent = player.inWater ? 'WATER (POND)' : 'DOCK / LAND';
    }
    if (this.posEl) {
      this.posEl.textContent = `(${player.x.toFixed(1)}, ${player.z.toFixed(1)})`;
    }
    if (this.lockHintEl) {
      this.lockHintEl.classList.toggle('hidden', player.isLocked());
    }
  }
}
