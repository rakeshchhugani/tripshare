import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ProgressService } from '../services/progress.service';

@Component({
  selector: 'app-progress-bar',
  standalone: true,
  imports: [CommonModule],
  template: `<div class="progress-bar" [class.active]="progress.active()"></div>`,
  styles: [`
    .progress-bar {
      position: fixed;
      top: 0;
      left: 0;
      width: 0;
      height: 3px;
      background: #1269f3;
      z-index: 9999;
      transition: opacity 0.3s ease;
      opacity: 0;
    }
    .progress-bar.active {
      opacity: 1;
      width: 100%;
      transition: width 2.5s cubic-bezier(0.1, 0.05, 0, 1), opacity 0.3s ease;
    }
  `]
})
export class ProgressBarComponent {
  readonly progress = inject(ProgressService);
}
