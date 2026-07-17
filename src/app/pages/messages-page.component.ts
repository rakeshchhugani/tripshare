import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, ElementRef, OnDestroy, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ChatMessage, Conversation, DirectMessage, TripChatSummary } from '../models';
import { ApiService, mediaBaseUrl } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { NotificationService } from '../services/notification.service';
import { DicebearPipe } from '../pipes/dicebear.pipe';
import { environment } from '../../environments/environment';

interface InboxItem {
  kind: 'dm' | 'trip';
  id: number;
  title: string;
  subtitle: string | null;
  preview: string;
  lastMessageAt: string | null;
  unreadCount: number;
  routerLink: (string | number)[];
  avatarUrl?: string | null;
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, DicebearPipe],
  template: `
    <section class="container section">
      <div class="section-head">
        <h1>Messages</h1>
        <p>Direct conversations with hosts and travelers.</p>
      </div>

      <div class="msg-shell" [class.has-active]="activeKind() !== null">
        <!-- ── CONVERSATION LIST ── -->
        <div class="conv-list">
          <div class="conv-empty" *ngIf="!loadingList() && inboxItems().length === 0">
            <div class="empty-icon">💬</div>
            <h3>No conversations yet</h3>
            <p>Message a host from a trip page to start planning.</p>
            <a class="button primary small" routerLink="/discover">Browse trips</a>
          </div>

          <a class="conv-item" *ngFor="let item of inboxItems()"
             [class.active]="item.kind === activeKind() && item.id === activeId()" [class.unread]="item.unreadCount > 0"
             [routerLink]="item.routerLink">
            <img class="conv-av" *ngIf="item.kind === 'dm'" [src]="avatarSrc(item.title, item.avatarUrl)" [alt]="item.title" />
            <div class="conv-av trip-av" *ngIf="item.kind === 'trip'">🚗</div>
            <div class="conv-info">
              <div class="conv-top-row">
                <strong>{{ item.title }}</strong>
                <time *ngIf="item.lastMessageAt">{{ relativeTime(item.lastMessageAt) }}</time>
              </div>
              <span class="conv-trip">{{ item.subtitle }}</span>
              <p class="conv-preview">{{ item.preview }}</p>
            </div>
            <span class="conv-unread-badge" *ngIf="item.unreadCount > 0">{{ item.unreadCount > 9 ? '9+' : item.unreadCount }}</span>
          </a>
        </div>

        <!-- ── THREAD ── -->
        <div class="thread-panel">
          <div class="thread-empty" *ngIf="activeKind() === null">
            <div class="empty-icon">✉️</div>
            <h3>Select a conversation</h3>
            <p>Pick a conversation from the list to view messages.</p>
          </div>

          <div class="thread-empty" *ngIf="activeKind() !== null && threadNotFound()">
            <div class="empty-icon">🔒</div>
            <h3>Conversation not found</h3>
            <p>This conversation doesn't exist or you don't have access to it.</p>
            <a class="button primary small" routerLink="/messages">Back to Messages</a>
          </div>

          <ng-container *ngIf="activeKind() !== null && !threadNotFound()">
            <div class="thread-head" *ngIf="activeKind() === 'dm'">
              <a class="back-link" routerLink="/messages">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
              </a>
              <img class="th-av" [src]="avatarSrc(activeConversation()?.otherUserName ?? '', activeConversation()?.otherUserAvatarUrl)" [alt]="activeConversation()?.otherUserName ?? ''" />
              <div class="th-info">
                <a class="th-name" [routerLink]="['/users', activeConversation()?.otherUserId]">{{ activeConversation()?.otherUserName }}</a>
                <a class="th-trip" *ngIf="activeConversation()?.tripTitle" [routerLink]="['/trips', activeConversation()?.tripId]">
                  Re: {{ activeConversation()?.tripTitle }}
                </a>
              </div>
            </div>

            <div class="thread-head" *ngIf="activeKind() === 'trip'">
              <a class="back-link" routerLink="/messages">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
              </a>
              <div class="conv-av trip-av th-av">🚗</div>
              <div class="th-info">
                <a class="th-name" [routerLink]="['/trips', activeId()]">{{ activeTripChat()?.title }}</a>
                <span class="th-trip">{{ activeTripChat()?.origin }} → {{ activeTripChat()?.destination }}</span>
              </div>
            </div>

            <div class="message-list" #messageList>
              <ng-container *ngFor="let message of messages; let i = index">
                <div class="date-sep" *ngIf="showDateSeparator(i)">{{ dateSeparatorLabel(message.createdAt) }}</div>
                <div class="bubble" [class.self]="message.senderId === auth.user()?.id" [class.pending]="message.id < 0">
                  <strong class="bubble-sender" *ngIf="activeKind() === 'trip' && message.senderId !== auth.user()?.id">{{ message.senderName }}</strong>
                  <p>{{ message.message }}</p>
                  <span class="bubble-time">{{ message.createdAt | date:'h:mm a' }}</span>
                </div>
              </ng-container>
              <p class="no-messages" *ngIf="!loadingThread() && messages.length === 0">
                No messages yet. Say hello!
              </p>
            </div>
            <div class="live-indicator" *ngIf="connected()"><span class="live-dot"></span> Live</div>
            <form class="composer" (ngSubmit)="send()">
              <input [(ngModel)]="draft" name="draft" placeholder="Write a message" autocomplete="off" />
              <button class="button primary" type="submit" [disabled]="!draft.trim()">Send</button>
            </form>
          </ng-container>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .section { padding:24px 0 50px; }
    .section-head { margin-bottom:20px; }
    .section-head h1 { margin:0 0 6px; font-family:var(--font-display); font-size:clamp(28px,5vw,44px); line-height:1.02; }
    .section-head p { margin:0; color:var(--body); }

    .msg-shell { display:grid; grid-template-columns:320px 1fr; gap:0; border:1px solid var(--line); border-radius:24px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); overflow:hidden; min-height:560px; }

    .conv-list { border-right:1px solid var(--line); overflow-y:auto; max-height:640px; }
    .conv-empty { padding:40px 20px; text-align:center; }
    .conv-empty .empty-icon { font-size:34px; margin-bottom:10px; }
    .conv-empty h3 { margin:0 0 6px; font-size:17px; }
    .conv-empty p { margin:0 0 16px; color:var(--body); font-size:13px; }

    .conv-item { display:flex; gap:10px; align-items:flex-start; padding:14px 16px; border-bottom:1px solid var(--line); text-decoration:none; color:inherit; position:relative; }
    .conv-item:hover { background:#f7f9fc; }
    .conv-item.active { background:#eef4ff; }
    .conv-av { width:42px; height:42px; border-radius:50%; object-fit:cover; flex-shrink:0; }
    .conv-av.trip-av { display:flex; align-items:center; justify-content:center; background:#eef4ff; font-size:18px; }
    .conv-info { min-width:0; flex:1; }
    .conv-top-row { display:flex; justify-content:space-between; gap:8px; align-items:baseline; }
    .conv-top-row strong { font-size:14px; }
    .conv-top-row time { font-size:11px; color:var(--body); white-space:nowrap; }
    .conv-trip { display:block; font-size:11px; font-weight:700; color:var(--blue); margin-top:1px; }
    .conv-preview { margin:3px 0 0; font-size:12.5px; color:var(--body); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .conv-item.unread .conv-preview { color:var(--ink); font-weight:600; }
    .conv-unread-badge { align-self:center; min-width:18px; height:18px; padding:0 5px; border-radius:999px; background:var(--blue); color:#fff; font-size:10.5px; font-weight:800; display:flex; align-items:center; justify-content:center; }

    .thread-panel { display:flex; flex-direction:column; min-width:0; }
    .thread-empty { margin:auto; text-align:center; padding:40px; }
    .thread-empty .empty-icon { font-size:36px; margin-bottom:10px; }
    .thread-empty h3 { margin:0 0 6px; }
    .thread-empty p { margin:0; color:var(--body); font-size:13px; }

    .thread-head { display:flex; align-items:center; gap:10px; padding:14px 18px; border-bottom:1px solid var(--line); }
    .back-link { display:none; color:var(--ink); }
    .th-av { width:38px; height:38px; border-radius:50%; object-fit:cover; }
    .th-av.trip-av { width:38px; height:38px; font-size:16px; }
    .th-info { display:flex; flex-direction:column; min-width:0; }
    .th-name { font-weight:800; font-size:14.5px; color:var(--ink); text-decoration:none; }
    .th-name:hover { text-decoration:underline; }
    .th-trip { font-size:11.5px; color:var(--blue); text-decoration:none; }
    .th-trip:hover { text-decoration:underline; }

    .message-list { flex:1; display:flex; flex-direction:column; gap:10px; padding:18px; overflow-y:auto; scroll-behavior:smooth; }
    .date-sep { align-self:center; margin:6px 0; padding:4px 14px; border-radius:999px; background:#eef1f5; color:var(--body); font-size:11px; font-weight:700; }
    .bubble { max-width:70%; padding:11px 14px; border-radius:16px 16px 16px 5px; background:#f4f7fb; }
    .bubble.self { align-self:flex-end; color:#fff; background:var(--blue); border-radius:16px 16px 5px 16px; }
    .bubble.pending { opacity:.6; }
    .bubble p { margin:0; line-height:1.5; font-size:14px; }
    .bubble-sender { display:block; font-size:11.5px; font-weight:800; opacity:.7; margin-bottom:2px; }
    .bubble-time { display:block; margin-top:4px; font-size:10px; opacity:.65; }
    .no-messages { margin:auto; color:var(--body); font-size:14px; text-align:center; }

    .live-indicator { display:flex; align-items:center; gap:6px; font-size:11px; font-weight:700; color:#0b5f4b; padding:0 18px 6px; }
    .live-dot { width:7px; height:7px; border-radius:50%; background:#22c55e; animation:pulse 1.8s ease-in-out infinite; }
    @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:.35; } }

    .composer { display:grid; grid-template-columns:1fr 110px; gap:10px; padding:14px 18px; border-top:1px solid var(--line); }
    input { height:46px; padding:0 14px; border:1px solid var(--line); border-radius:14px; background:#fff; font-size:14px; font-family:inherit; }
    input:focus { outline:none; border-color:var(--blue); }
    button:disabled { opacity:.5; cursor:not-allowed; }

    @media (max-width:820px) {
      .msg-shell { grid-template-columns:1fr; min-height:auto; }
      .conv-list { max-height:none; }
      .msg-shell.has-active .conv-list { display:none; }
      .msg-shell:not(.has-active) .thread-panel { display:none; }
      .back-link { display:inline-flex; }
      .message-list { height:calc(100vh - 340px); }
    }
  `]
})
export class MessagesPageComponent implements OnDestroy {
  @ViewChild('messageList') private messageListRef!: ElementRef<HTMLDivElement>;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly auth = inject(AuthService);
  readonly notifications = inject(NotificationService);

  readonly conversations = signal<Conversation[]>([]);
  readonly tripChats = signal<TripChatSummary[]>([]);
  readonly inboxItems = computed<InboxItem[]>(() => {
    const dmItems: InboxItem[] = this.conversations().map((c) => ({
      kind: 'dm',
      id: c.id,
      title: c.otherUserName,
      subtitle: c.tripTitle,
      preview: c.lastMessage || 'Say hello 👋',
      lastMessageAt: c.lastMessageAt,
      unreadCount: c.unreadCount,
      routerLink: ['/messages', c.id],
      avatarUrl: c.otherUserAvatarUrl
    }));
    const tripItems: InboxItem[] = this.tripChats().map((t) => ({
      kind: 'trip',
      id: t.id,
      title: t.title,
      subtitle: `${t.origin} → ${t.destination}`,
      preview: t.lastMessage ? `${t.lastSenderName}: ${t.lastMessage}` : 'No messages yet',
      lastMessageAt: t.lastMessageAt,
      unreadCount: 0,
      routerLink: ['/messages', 'trip', t.id]
    }));
    return [...dmItems, ...tripItems].sort((a, b) => {
      if (!a.lastMessageAt) return 1;
      if (!b.lastMessageAt) return -1;
      return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
    });
  });
  readonly loadingList = signal(true);
  readonly activeId = signal<number | null>(null);
  readonly activeKind = signal<'dm' | 'trip' | null>(null);
  readonly loadingThread = signal(false);
  readonly threadNotFound = signal(false);
  readonly connected = signal(false);
  messages: (ChatMessage | DirectMessage)[] = [];
  draft = '';

  private eventSource: EventSource | null = null;

  constructor() {
    this.loadConversations();
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      const tripId = params.get('tripId');
      this.eventSource?.close();
      this.eventSource = null;
      this.connected.set(false);
      this.messages = [];
      this.threadNotFound.set(false);
      if (tripId) {
        this.activeKind.set('trip');
        this.activeId.set(Number(tripId));
        this.openTripThread(Number(tripId));
      } else if (id) {
        this.activeKind.set('dm');
        this.activeId.set(Number(id));
        this.openThread(Number(id));
      } else {
        this.activeKind.set(null);
        this.activeId.set(null);
      }
    });
  }

  activeConversation(): Conversation | undefined {
    return this.conversations().find((c) => c.id === this.activeId());
  }

  activeTripChat(): TripChatSummary | undefined {
    return this.tripChats().find((t) => t.id === this.activeId());
  }

  private loadConversations(): void {
    this.loadingList.set(true);
    this.api.getConversations().subscribe({
      next: (list) => { this.conversations.set(list); this.loadingList.set(false); },
      error: () => this.loadingList.set(false)
    });
    this.api.getMyTripChats().subscribe({
      next: (list) => this.tripChats.set(list),
      error: () => {}
    });
  }

  private openThread(id: number): void {
    this.loadingThread.set(true);
    this.api.getConversationMessages(id).subscribe({
      next: (list) => {
        this.messages = list;
        this.loadingThread.set(false);
        this.connectSse(id);
        requestAnimationFrame(() => this.scrollToBottom());
        this.markRead(id);
      },
      error: () => {
        this.loadingThread.set(false);
        this.threadNotFound.set(true);
      }
    });
  }

  private openTripThread(tripId: number): void {
    this.loadingThread.set(true);
    this.api.getMessages(String(tripId)).subscribe({
      next: (list) => {
        this.messages = list;
        this.loadingThread.set(false);
        this.connectTripSse(tripId);
        requestAnimationFrame(() => this.scrollToBottom());
      },
      error: () => {
        this.loadingThread.set(false);
        this.threadNotFound.set(true);
      }
    });
  }

  private connectTripSse(tripId: number): void {
    const url = `${environment.apiUrl}/trips/${tripId}/messages/stream?token=${this.auth.token()}`;
    this.eventSource = new EventSource(url);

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

  private markRead(id: number): void {
    // Always call through (idempotent server-side) rather than gating on the
    // local conversations() cache, which may not have loaded yet on direct navigation.
    this.api.markConversationRead(id).subscribe({
      next: () => {
        this.conversations.set(this.conversations().map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)));
        this.notifications.fetchCount();
      }
    });
  }

  private connectSse(id: number): void {
    const url = `${environment.apiUrl}/conversations/${id}/messages/stream?token=${this.auth.token()}`;
    this.eventSource = new EventSource(url);

    this.eventSource.addEventListener('open', () => {
      this.connected.set(true);
      this.cdr.detectChanges();
    });

    this.eventSource.addEventListener('message', (e: MessageEvent) => {
      const msg: DirectMessage = JSON.parse(e.data);
      const optimisticIdx = this.messages.findIndex(
        (m) => m.id < 0 && m.senderId === msg.senderId && m.message === msg.message
      );
      if (optimisticIdx >= 0) {
        this.messages = this.messages.map((m, i) => (i === optimisticIdx ? msg : m));
      } else if (!this.messages.some((m) => m.id === msg.id)) {
        this.messages = [...this.messages, msg];
        if (msg.senderId !== this.auth.user()?.id) this.markRead(id);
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
    this.eventSource?.close();
  }

  private scrollToBottom(): void {
    const el = this.messageListRef?.nativeElement;
    if (el) el.scrollTop = el.scrollHeight;
  }

  private readonly dicebear = new DicebearPipe();

  avatarSrc(name: string, url?: string | null): string {
    if (url) return `${mediaBaseUrl}${url}`;
    return this.dicebear.transform(name);
  }

  relativeTime(iso: string): string {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'now';
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d`;
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  showDateSeparator(index: number): boolean {
    if (index === 0) return true;
    const prev = new Date(this.messages[index - 1].createdAt).toDateString();
    const curr = new Date(this.messages[index].createdAt).toDateString();
    return prev !== curr;
  }

  dateSeparatorLabel(iso: string): string {
    const date = new Date(iso);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return date.toLocaleDateString('en-IN', {
      weekday: 'short', day: 'numeric', month: 'short',
      year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined
    });
  }

  send(): void {
    const text = this.draft.trim();
    const id = this.activeId();
    const kind = this.activeKind();
    if (!text || id === null || kind === null) return;
    this.draft = '';

    const user = this.auth.user()!;
    const tempId = -Date.now();

    if (kind === 'dm') {
      const optimistic: DirectMessage = {
        id: tempId,
        conversationId: id,
        senderId: user.id,
        senderName: user.name,
        message: text,
        readAt: null,
        createdAt: new Date().toISOString()
      };
      this.messages = [...this.messages, optimistic];
      requestAnimationFrame(() => this.scrollToBottom());

      this.api.sendDirectMessage(id, text).subscribe({
        next: (confirmed) => {
          if (this.messages.some((m) => m.id === tempId)) {
            this.messages = this.messages.map((m) => (m.id === tempId ? confirmed : m));
          }
          this.loadConversations();
        },
        error: () => {
          this.messages = this.messages.filter((m) => m.id !== tempId);
          this.draft = text;
        }
      });
      return;
    }

    const optimistic: ChatMessage = {
      id: tempId,
      tripId: id,
      senderId: user.id,
      senderName: user.name,
      message: text,
      createdAt: new Date().toISOString()
    };
    this.messages = [...this.messages, optimistic];
    requestAnimationFrame(() => this.scrollToBottom());

    this.api.sendMessage(String(id), { message: text }).subscribe({
      next: (confirmed) => {
        if (this.messages.some((m) => m.id === tempId)) {
          this.messages = this.messages.map((m) => (m.id === tempId ? confirmed : m));
        }
        this.loadConversations();
      },
      error: () => {
        this.messages = this.messages.filter((m) => m.id !== tempId);
        this.draft = text;
      }
    });
  }
}
