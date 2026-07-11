import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'dicebear', standalone: true })
export class DicebearPipe implements PipeTransform {
  private readonly BG_COLORS = 'b6e3f4,ffd5dc,c0aede,d1d4f9,ffdfbf,d1fae5,fde68a';

  transform(seed: string | null | undefined, style: 'adventurer' | 'initials' = 'adventurer'): string {
    const s = encodeURIComponent(seed?.trim() || 'user');
    return `https://api.dicebear.com/9.x/${style}/svg?seed=${s}&backgroundColor=${this.BG_COLORS}`;
  }
}
