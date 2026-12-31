import type { PlayerController } from '../core/PlayerController';

/**
 * [PHAN VUNG: UI - HUD Controller]
 * Cap nhat giao dien HTML/CSS (Buoc 5: HP, Stamina, Hotbar 4 o, REVEALED!, Ammo, Binoculars 4x, Toast).
 */
export class HudController {
  private readonly stateEl = document.getElementById('hud-state');
  private readonly surfaceEl = document.getElementById('hud-surface');
  private readonly crumbsEl = document.getElementById('hud-crumbs');
  private readonly flockEl = document.getElementById('hud-flock');

  private readonly hpTextEl = document.getElementById('hud-hp-text');
  private readonly hpFillEl = document.getElementById('hud-hp-fill');
  private readonly staminaTextEl = document.getElementById('hud-stamina-text');
  private readonly staminaFillEl = document.getElementById('hud-stamina-fill');

  private readonly revealedBadgeEl = document.getElementById('revealed-badge');
  private readonly revealedTimerEl = document.getElementById('revealed-timer');
  private readonly weaponLabelEl = document.getElementById('weapon-label');
  private readonly ammoValueEl = document.getElementById('ammo-value');

  private readonly crosshairEl = document.getElementById('crosshair');
  private readonly binoOverlayEl = document.getElementById('binoculars-overlay');
  private readonly toastEl = document.getElementById('toast-banner');
  private readonly lockHintEl = document.getElementById('lock-hint');
  private readonly slotEls = Array.from(document.querySelectorAll<HTMLElement>('.slot'));

  private toastTimer: number | null = null;

  public updateHud(player: PlayerController, crumbs: number, npcCount: number): void {
    if (this.stateEl) this.stateEl.textContent = player.state;
    if (this.surfaceEl) this.surfaceEl.textContent = player.inWater ? 'WATER' : 'LAND';
    if (this.crumbsEl) this.crumbsEl.textContent = String(crumbs);
    if (this.flockEl) this.flockEl.textContent = String(npcCount);

    // HP & Stamina
    const hpPct = Math.max(0, Math.round((player.hp / player.maxHp) * 100));
    if (this.hpTextEl) this.hpTextEl.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    if (this.hpFillEl) this.hpFillEl.style.width = `${hpPct}%`;

    const stamPct = Math.max(0, Math.min(100, Math.round(player.stamina)));
    if (this.staminaTextEl) this.staminaTextEl.textContent = `${stamPct}%`;
    if (this.staminaFillEl) this.staminaFillEl.style.width = `${stamPct}%`;

    // Hotbar active slot
    for (const el of this.slotEls) {
      el.classList.toggle('active', Number(el.dataset.slot) === player.activeSlot);
    }

    // Crosshair & Binoculars 4.0x
    this.crosshairEl?.classList.toggle('armed', player.isArmed());
    this.binoOverlayEl?.classList.toggle('hidden', !player.isZooming);

    // Weapon / Ammo readout
    if (this.weaponLabelEl && this.ammoValueEl) {
      if (player.activeSlot === 1) {
        this.weaponLabelEl.textContent = player.reloadTimer > 0 ? 'RELOADING...' : 'REVOLVER';
        this.ammoValueEl.textContent = `${player.ammo} / ${player.maxAmmo}`;
      } else if (player.activeSlot === 2) {
        this.weaponLabelEl.textContent = 'BINOCULARS';
        this.ammoValueEl.textContent = player.isZooming ? '4.0x ACTIVE' : 'CLICK ZOOM';
      } else if (player.activeSlot === 3) {
        this.weaponLabelEl.textContent = 'BREAD BOMB';
        this.ammoValueEl.textContent = `${player.breadBombs} LEFT`;
      } else {
        this.weaponLabelEl.textContent = 'DISGUISE MODE';
        this.ammoValueEl.textContent = 'HIDDEN';
      }
    }

    // REVEALED! badge
    const isExposed = player.isArmed() || player.revealedTimer > 0;
    this.revealedBadgeEl?.classList.toggle('hidden', !isExposed);
    if (this.revealedTimerEl && isExposed) {
      this.revealedTimerEl.textContent =
        player.revealedTimer > 0 ? `${player.revealedTimer.toFixed(1)}s` : 'ARMED';
    }

    this.lockHintEl?.classList.toggle('hidden', player.isLocked());
  }

  public showToast(message: string, durationMs = 2000, isDanger = false): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.classList.toggle('danger', isDanger);
    this.toastEl.classList.remove('hidden');

    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl?.classList.add('hidden');
    }, durationMs);
  }
}
