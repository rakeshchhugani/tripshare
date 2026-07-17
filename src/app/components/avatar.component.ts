import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { mediaBaseUrl } from '../services/api.service';

const AVATAR_COLORS = ['#1269f3', '#0b5f4b', '#b0388a', '#e56c0a', '#7c3aed', '#047857'];

@Component({
  selector: 'app-avatar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="app-avatar" [style.width.px]="size" [style.height.px]="size" [style.fontSize.px]="size * 0.42" [style.background]="url ? 'transparent' : bgColor">
      <img *ngIf="url" [src]="fullUrl" [alt]="name" />
      <span *ngIf="!url">{{ initial }}</span>
    </div>
  `,
  styles: [`
    .app-avatar { border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 800; text-transform: uppercase; flex-shrink: 0; }
    .app-avatar img { width: 100%; height: 100%; object-fit: cover; }
  `]
})
export class AvatarComponent {
  @Input() name = '';
  @Input() url: string | null | undefined = null;
  @Input() size = 40;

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
