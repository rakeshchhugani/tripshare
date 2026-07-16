import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, ElementRef, OnDestroy, ViewChild, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ChatMessage, Trip } from '../models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { environment } from '../../environments/environment';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="container section">

      <!-- Loading (only while authenticated and check is pending) -->
      <div class="state-card" *ngIf="canAccess() === null && auth.isAuthenticated()">
        <h2>Checking access…</h2>
        <p>Verifying your membership for this trip.</p>
      </div>

      <!-- Access denied: not authenticated, OR access check failed, OR logged out mid-session -->
      <div class="state-card locked-card" *ngIf="!auth.isAuthenticated() || canAccess() === false">
        <div class="lock-icon">🔒</div>
        <h2>Members only</h2>
        <p *ngIf="!auth.isAuthenticated()">
          You need to sign in and be an approved member of this trip to read the chat.
        </p>
        <p *ngIf="auth.isAuthenticated()">
          Only the host and approved travelers can access this chat. Request a seat on the trip page to join.
        </p>
        <div class="state-actions">
          <a class="button primary" [routerLink]="['/trips', tripId]">Back to trip</a>
          <a class="button secondary" routerLink="/auth" *ngIf="!auth.isAuthenticated()">Sign in</a>
        </div>
      </div>

      <!-- Chat: only when authenticated AND access granted -->
      <ng-container *ngIf="canAccess() === true && auth.isAuthenticated()">
        <div class="section-head">
          <div class="trip-label" *ngIf="trip()">
            <span class="trip-route">{{ trip()!.origin }} → {{ trip()!.destination }}</span>
          </div>
          <h1>{{ trip()?.title ?? 'Trip planning chat' }}</h1>
          <p>Use this thread to align on timing, pickup, expenses, and any group expectations before the trip begins.</p>
          <a class="back-link" [routerLink]="['/trips', tripId]">← Back to trip</a>
        </div>
        <div class="chat-shell">
          <div class="message-list" #messageList>
            <div
              class="bubble"
              [class.self]="message.senderId === auth.user()?.id"
              [class.pending]="message.id < 0"
              *ngFor="let message of messages"
            >
              <strong>{{ message.senderName }}</strong>
              <p>{{ message.message }}</p>
            </div>
            <p class="no-messages" *ngIf="messages.length === 0">
              No messages yet. Start the conversation!
            </p>
          </div>
          <div class="live-indicator" *ngIf="connected()">
            <span class="live-dot"></span> Live
          </div>
          <form class="composer" (ngSubmit)="send()">
            <input [(ngModel)]="draft" name="draft" placeholder="Write a planning message" />
            <button class="button primary" type="submit" [disabled]="!draft.trim()">Send</button>
          </form>
        </div>
      </ng-container>

    </section>
  `,
  styles: [`
    .section { padding:24px 0 50px; }
    .trip-label { margin-bottom:8px; }
    .trip-route { display:inline-block; padding:4px 12px; background:#f0f4ff; color:var(--blue); border-radius:20px; font-size:13px; font-weight:600; }
    .section-head h1 { margin:0 0 10px; font-family:var(--font-display); font-size:clamp(28px,5vw,48px); line-height:1.02; }
    .section-head p { margin:0 0 10px; color:var(--body); line-height:1.6; }
    .back-link { display:inline-block; margin-bottom:18px; font-size:13px; font-weight:700; color:var(--blue); text-decoration:none; }
    .back-link:hover { text-decoration:underline; }
    .chat-shell { padding:20px; border:1px solid var(--line); border-radius:28px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .message-list { display:flex; flex-direction:column; gap:12px; margin-bottom:12px; height:420px; overflow-y:auto; padding:4px 4px 4px 0; scroll-behavior:smooth; }
    .bubble { max-width:78%; padding:14px 16px; border-radius:18px 18px 18px 6px; background:#f4f7fb; }
    .bubble.self { align-self:flex-end; color:#fff; background:var(--blue); border-radius:18px 18px 6px 18px; }
    .bubble.pending { opacity:.6; }
    .bubble strong { display:block; margin-bottom:4px; font-size:13px; opacity:.8; }
    .bubble.self strong { opacity:.75; }
    .bubble p { margin:0; line-height:1.5; }
    .no-messages { margin:auto; color:var(--body); font-size:14px; text-align:center; padding:20px 0; }
    .live-indicator { display:flex; align-items:center; gap:6px; font-size:12px; font-weight:700; color:#0b5f4b; margin-bottom:10px; }
    .live-dot { width:8px; height:8px; border-radius:50%; background:#22c55e; animation:pulse 1.8s ease-in-out infinite; }
    @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:.35; } }
    .composer { display:grid; grid-template-columns:1fr 140px; gap:12px; }
    input { height:52px; padding:0 14px; border:1px solid var(--line); border-radius:16px; background:#fff; font-size:14px; font-family:inherit; }
    input:focus { outline:none; border-color:var(--blue); }
    /* State cards */
    .state-card { max-width:520px; margin:40px auto; padding:40px 32px; text-align:center; border:1px solid var(--line); border-radius:30px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .state-card h2 { margin:0 0 12px; font-family:var(--font-display); font-size:32px; }
    .state-card p { margin:0 0 24px; color:var(--body); line-height:1.6; }
    .locked-card { border-color:#f0c550; background:#fffdf5; }
    .lock-icon { font-size:40px; margin-bottom:14px; }
    .state-actions { display:flex; justify-content:center; gap:12px; flex-wrap:wrap; }
    button:disabled { opacity:.5; cursor:not-allowed; }
    @media (max-width:760px) { .composer { grid-template-columns:1fr; } .bubble { max-width:100%; } }
  `]
})
export class ChatPageComponent implements OnDestroy {
  @ViewChild('messageList') private messageListRef!: ElementRef<HTMLDivElement>;

  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly auth = inject(AuthService);

  readonly tripId = this.route.snapshot.paramMap.get('id') || '';
  readonly canAccess = signal<boolean | null>(null);
  readonly connected = signal(false);
  readonly trip = signal<Trip | null>(null);
  messages: ChatMessage[] = [];
  draft = '';

  private eventSource: EventSource | null = null;
  private tripSub: Subscription | null = null;

  constructor() {
    // Close the SSE stream the moment the user signs out so the connection is not
    // left open and the chat shell is no longer rendered (template also guards with
    // auth.isAuthenticated(), but closing here frees the browser connection slot).
    effect(() => {
      if (!this.auth.isAuthenticated() && this.eventSource) {
        this.eventSource.close();
        this.eventSource = null;
      }
    });

    this.tripSub = this.api.getTrip(this.tripId).subscribe({
      next: (trip) => {
        const user = this.auth.user();
        if (!user) { this.canAccess.set(false); return; }
        const tripHostId = trip.hostId ?? trip.host?.id;
        const isHost = user.id === tripHostId;
        const isApproved = (trip.requests ?? []).some(
          (r) => r.travelerId === user.id && r.status === 'approved'
        );
        if (isHost || isApproved) {
          this.trip.set(trip);
          this.canAccess.set(true);
          this.messages = trip.messages ?? [];
          this.connectSse();
          requestAnimationFrame(() => this.scrollToBottom());
        } else {
          this.canAccess.set(false);
        }
      },
      error: () => this.canAccess.set(false)
    });
  }

  connectSse(): void {
    const url = `${environment.apiUrl}/trips/${this.tripId}/messages/stream?token=${this.auth.token()}`;
    this.eventSource = new EventSource(url);

    // EventSource fires outside Angular's change detection — call detectChanges()
    // after each state update so the view re-renders immediately, not on the next
    // user interaction.
    this.eventSource.addEventListener('open', () => {
      this.connected.set(true);
      this.cdr.detectChanges();
    });

    this.eventSource.addEventListener('message', (e: MessageEvent) => {
      const msg: ChatMessage = JSON.parse(e.data);
      const optimisticIdx = this.messages.findIndex(
        (m) => m.id < 0 && m.senderId === msg.senderId && m.message === msg.message
      );
      if (optimisticIdx >= 0) {
        this.messages = this.messages.map((m, i) => (i === optimisticIdx ? msg : m));
      } else if (!this.messages.some((m) => m.id === msg.id)) {
        this.messages = [...this.messages, msg];
      }
      this.cdr.detectChanges();
      requestAnimationFrame(() => this.scrollToBottom());
    });

    this.eventSource.addEventListener('error', () => {
      this.connected.set(false);
      this.cdr.detectChanges();
    });
  }

  ngOnDestroy(): void {
    this.tripSub?.unsubscribe();
    this.eventSource?.close();
  }

  private scrollToBottom(): void {
    const el = this.messageListRef?.nativeElement;
    if (el) el.scrollTop = el.scrollHeight;
  }

  send(): void {
    const text = this.draft.trim();
    if (!text) return;
    this.draft = '';

    const user = this.auth.user()!;
    const tempId = -Date.now();
    const optimistic: ChatMessage = {
      id: tempId,
      tripId: parseInt(this.tripId),
      senderId: user.id,
      senderName: user.name,
      message: text,
      createdAt: new Date().toISOString()
    };
    this.messages = [...this.messages, optimistic];
    requestAnimationFrame(() => this.scrollToBottom());

    this.api.sendMessage(this.tripId, { message: text }).subscribe({
      next: (confirmed) => {
        if (this.messages.some((m) => m.id === tempId)) {
          this.messages = this.messages.map((m) => (m.id === tempId ? confirmed : m));
        }
      },
      error: () => {
        this.messages = this.messages.filter((m) => m.id !== tempId);
        this.draft = text;
      }
    });
  }
}
