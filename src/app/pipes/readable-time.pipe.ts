import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'readableTime', standalone: true })
export class ReadableTimePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) return '';
    const [hourStr, minuteStr] = value.split(':');
    const hour = parseInt(hourStr, 10);
    const minute = parseInt(minuteStr, 10);
    if (isNaN(hour) || isNaN(minute)) return value;
    const period = hour < 12 ? 'AM' : 'PM';
    const displayHour = hour % 12 === 0 ? 12 : hour % 12;
    const displayMinute = minute.toString().padStart(2, '0');
    return `${displayHour}:${displayMinute} ${period}`;
  }
}
