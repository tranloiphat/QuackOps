import type { PlayerController } from '../core/PlayerController';

/**
 * [PHAN VUNG: UI - HUD Controller]
 * Cap nhat giao dien HTML/CSS (Buoc 4: State, Surface, Stamina, Crumbs & so vit NPC).
 */
export class HudController {
  private readonly stateEl = document.getElementById('hud-state');
  private readonly surfaceEl = document.getElementById('hud-surface');
  private readonly posEl = document.getElementById('hud-pos');
  private readonly crumbsEl = document.getElementById('hud-crumbs');
  private readonly flockEl = document.getElementById('hud-flock');
  private readonly staminaTextEl = document.getElementById('hud-stamina-text');
  private readonly staminaFillEl = document.getElementById('hud-stamina-fill');
  private readonly lockHintEl = document.getElementById('lock-hint');

  public updateHud(player: PlayerController, crumbs: number, npcCount: number): void {
    if (this.stateEl) {
      this.stateEl.textContent = player.state;
    }
    if (this.surfaceEl) {
      this.surfaceEl.textContent = player.inWater ? 'WATER (POND)' : 'DOCK / LAND';
    }
    if (this.posEl) {
      this.posEl.textContent = `(${player.x.toFixed(1)}, ${player.z.toFixed(1)})`;
    }
    if (this.crumbsEl) {
      this.crumbsEl.textContent = String(crumbs);
    }
    if (this.flockEl) {
      this.flockEl.textContent = String(npcCount);
    }
    if (this.staminaTextEl) {
      this.staminaTextEl.textContent = `${Math.round(player.stamina)}%`;
    }
    if (this.staminaFillEl) {
      this.staminaFillEl.style.width = `${Math.max(0, Math.min(100, player.stamina))}%`;
    }
    if (this.lockHintEl) {
      this.lockHintEl.classList.toggle('hidden', player.isLocked());
    }
  }
}
