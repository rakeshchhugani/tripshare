import { CommonModule } from '@angular/common';
import { Component, HostBinding, Input } from '@angular/core';
import { mediaBaseUrl } from '../services/api.service';

const AVATAR_COLORS = ['#1269f3', '#0b5f4b', '#b0388a', '#e56c0a', '#7c3aed', '#047857'];

@Component({
  selector: 'app-avatar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="app-avatar" [style.fontSize.px]="size * 0.42" [style.background]="url ? 'transparent' : bgColor">
      <img *ngIf="url" [src]="fullUrl" [alt]="name" />
      <span *ngIf="!url">{{ initial }}</span>
    </div>
  `,
  styles: [`
    /* Fills whatever box the host actually ends up with (100%, not a fixed px size) — so if a
       consuming page adds a border to the host, this shrinks to fit inside it via the host's own
       box-sizing:border-box instead of overflowing past it. */
    .app-avatar { width: 100%; height: 100%; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 800; text-transform: uppercase; flex-shrink: 0; }
    .app-avatar img { width: 100%; height: 100%; object-fit: cover; }
  `]
})
export class AvatarComponent {
  @Input() name = '';
  @Input() url: string | null | undefined = null;
  @Input() size = 40;

  // The host element itself has no intrinsic size (custom elements have none by default), so
  // without this it stretches to fill whatever containing block it's in instead of hugging the
  // avatar circle — throwing off anything absolutely positioned against it (e.g. a camera/edit
  // button anchored to the avatar's corner).
  @HostBinding('style.display') readonly hostDisplay = 'block';
  @HostBinding('style.width.px') get hostWidth(): number { return this.size; }
  @HostBinding('style.height.px') get hostHeight(): number { return this.size; }

  get initial(): string {
    return (this.name || '?').trim()[0]?.toUpperCase() || '?';
  }

  get bgColor(): string {
    return AVATAR_COLORS[(this.name || ' ').charCodeAt(0) % AVATAR_COLORS.length];
  }

  get fullUrl(): string {
    if (!this.url) return '';
    return this.url.startsWith('http') ? this.url : `${mediaBaseUrl}${this.url}`;
  }
}
