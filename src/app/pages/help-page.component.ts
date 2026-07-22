import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ApiService } from '../services/api.service';

const FAQS = [
  {
    q: 'How do I join a trip?',
    a: 'Go to Discover, open a trip, and click "Request to join". Fill in a short intro. The host will review and approve or reject your request.'
  },
  {
    q: 'How do I access the group chat?',
    a: 'Once the host approves your request, a "Open chat" button appears on the trip card in My Trips. All approved travelers and the host share one chat.'
  },
  {
    q: 'How do I become a host?',
    a: 'Go to your Profile (Account in the nav), change your role to "Host" or "Both", and save. The "Host a trip" link and the Hosting tab in My Trips will appear.'
  },
  {
    q: 'My request has been pending for a long time. What should I do?',
    a: 'Hosts are notified of new requests on their dashboard. If there\'s no response after a day or two, try reaching out via the contact form below. In future updates, direct messaging will be available.'
  },
  {
    q: 'How is the cost split calculated?',
    a: 'The host sets an estimated split when creating the trip. This is the per-person share of travel costs. Actual payment is settled offline between travelers and the host.'
  },
  {
    q: 'Can I edit a trip after creating it?',
    a: 'Yes. As a host, use the "Edit" button on your dashboard or the "Edit trip details" button on the trip page. You can update dates, seats, cost, description, and more.'
  },
  {
    q: 'How do I cancel a trip I created?',
    a: 'In My Trips, under the Hosting tab, find the trip and click "Cancel Trip". This marks the trip as cancelled and removes it from discovery.'
  },
  {
    q: 'I can\'t sign in. What should I check?',
    a: 'Verify you\'re using the email and password from registration. Passwords are case-sensitive. If you\'ve forgotten your password, use the contact form below and we\'ll help reset it manually.'
  }
];

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="container section">

      <!-- Header -->
      <div class="page-head">
        <span class="eyebrow">Help & Support</span>
        <h1>How can we help?</h1>
        <p>Find answers to common questions or send us a message.</p>
      </div>

      <!-- Quick links -->
      <div class="quick-links">
        <a class="qlink" routerLink="/discover">Browse trips</a>
        <a class="qlink" routerLink="/me">Your profile</a>
        <a class="qlink" routerLink="/host/create" *ngIf="auth.isHost()">Create a trip</a>
        <a class="qlink" routerLink="/my-trips" [queryParams]="{tab:'hosting'}" *ngIf="auth.isHost()">Manage your trips</a>
      </div>

      <!-- FAQ -->
      <div class="faq-section">
        <h2>Frequently asked questions</h2>
        <div class="faq-list">
          <div class="faq-item" *ngFor="let item of faqs; let i = index">
            <button class="faq-q" (click)="toggle(i)" [class.open]="open === i" type="button">
              <span>{{ item.q }}</span>
              <span class="chevron">{{ open === i ? '▲' : '▼' }}</span>
            </button>
            <div class="faq-a" *ngIf="open === i">{{ item.a }}</div>
          </div>
        </div>
      </div>

      <!-- Contact form -->
      <div class="contact-section">
        <div class="contact-info">
          <h2>Still need help?</h2>
          <p>Send us a message and we'll get back to you within 24 hours.</p>
          <div class="info-items">
            <div class="info-item">
              <span class="info-label">Response time</span>
              <strong>Within 24 hours</strong>
            </div>
            <div class="info-item">
              <span class="info-label">Support hours</span>
              <strong>Mon – Sat, 9am – 6pm IST</strong>
            </div>
            <div class="info-item">
              <span class="info-label">Email us directly</span>
              <strong>support&#64;coroute.in</strong>
            </div>
          </div>
        </div>

        <div class="contact-card">
          <div class="success-state" *ngIf="submitted(); else formTpl">
            <span class="success-icon">✓</span>
            <h3>Message sent</h3>
            <p>We've received your message and will respond within 24 hours.</p>
            <button class="button secondary" type="button" (click)="reset()">Send another</button>
          </div>

          <ng-template #formTpl>
            <form (ngSubmit)="submit()" #contactForm="ngForm">
              <h3>Contact us</h3>

              <label>
                <span>Your name</span>
                <input [(ngModel)]="form.name" name="name" required maxlength="255" placeholder="Full name" #nameField="ngModel" [class.input-error]="nameField.invalid && nameField.touched" />
              </label>

              <label>
                <span>Email address</span>
                <input [(ngModel)]="form.email" name="email" type="email" required email maxlength="255" placeholder="you@example.com" #emailField="ngModel" [class.input-error]="emailField.invalid && emailField.touched" />
              </label>

              <label>
                <span>Subject</span>
                <select [(ngModel)]="form.subject" name="subject" required #subjectField="ngModel" [class.input-error]="subjectField.invalid && subjectField.touched">
                  <option value="" disabled>Select a topic</option>
                  <option value="Trip issue">Trip issue</option>
                  <option value="Account problem">Account problem</option>
                  <option value="Request / approval issue">Request / approval issue</option>
                  <option value="Chat issue">Chat issue</option>
                  <option value="Bug report">Bug report</option>
                  <option value="General inquiry">General inquiry</option>
                </select>
              </label>

              <label>
                <span>Message</span>
                <textarea [(ngModel)]="form.message" name="message" required rows="5" maxlength="5000" placeholder="Describe your issue or question in detail..." #msgField="ngModel" [class.input-error]="msgField.invalid && msgField.touched"></textarea>
              </label>

              <p class="error-msg" *ngIf="error()">{{ error() }}</p>

              <button class="button primary full" type="submit" [disabled]="sending()">
                <span *ngIf="sending()" class="btn-spinner"></span>
                {{ sending() ? 'Sending...' : 'Send message' }}
              </button>
            </form>
          </ng-template>
        </div>
      </div>

    </section>
  `,
  styles: [`
    .section { padding:24px 0 60px; }
    .page-head { margin-bottom:32px; }
    .eyebrow { display:inline-block; margin-bottom:14px; padding:8px 12px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:12px; font-weight:800; }
    h1 { margin:0 0 12px; font-family:var(--font-display); font-size:clamp(34px,5vw,58px); line-height:1.02; }
    .page-head p { margin:0; color:var(--body); font-size:16px; line-height:1.6; }
    /* Quick links */
    .quick-links { display:flex; gap:10px; flex-wrap:wrap; margin-bottom:40px; }
    .qlink { padding:10px 18px; border:1.5px solid var(--line); border-radius:999px; font-size:13px; font-weight:700; color:var(--ink); text-decoration:none; transition:border-color .15s, background .15s; }
    .qlink:hover { border-color:var(--blue); background:#f0f5ff; color:var(--blue); }
    /* FAQ */
    .faq-section { margin-bottom:48px; }
    h2 { margin:0 0 20px; font-family:var(--font-display); font-size:clamp(22px,3vw,32px); }
    .faq-list { display:grid; gap:10px; }
    .faq-item { border:1px solid var(--line); border-radius:18px; overflow:hidden; background:#fff; }
    .faq-q { width:100%; display:flex; justify-content:space-between; align-items:center; gap:16px; padding:18px 20px; background:none; border:none; font-size:15px; font-weight:700; color:var(--ink); text-align:left; cursor:pointer; transition:background .15s; }
    .faq-q:hover { background:var(--soft); }
    .faq-q.open { background:var(--soft); }
    .chevron { font-size:11px; color:var(--body); flex-shrink:0; }
    .faq-a { padding:0 20px 18px; color:var(--body); font-size:14px; line-height:1.7; border-top:1px solid var(--line); padding-top:14px; }
    /* Contact section */
    .contact-section { display:grid; grid-template-columns:1fr 480px; gap:40px; align-items:start; }
    .contact-info h2 { margin:0 0 12px; }
    .contact-info > p { margin:0 0 24px; color:var(--body); line-height:1.6; }
    .info-items { display:grid; gap:14px; }
    .info-item { padding:16px 18px; border-radius:18px; background:#fff; border:1px solid var(--line); }
    .info-label { display:block; font-size:11px; font-weight:800; color:var(--body); margin-bottom:4px; }
    .info-item strong { font-size:14px; }
    /* Contact card */
    .contact-card { padding:28px; border:1px solid var(--line); border-radius:28px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .contact-card h3 { margin:0 0 20px; font-family:var(--font-display); font-size:22px; }
    form { display:grid; gap:16px; }
    label { display:grid; gap:6px; }
    label span { color:var(--body); font-size:12px; font-weight:800; }
    input, select, textarea { width:100%; padding:12px 14px; border:1px solid var(--line); border-radius:14px; background:#fff; font-size:14px; font-family:inherit; transition:border-color .15s; box-sizing:border-box; }
    input { height:48px; }
    input:focus, select:focus, textarea:focus { outline:none; border-color:var(--blue); }
    input.input-error, select.input-error, textarea.input-error { border-color:#b24331; }
    textarea { resize:vertical; min-height:120px; }
    .full { width:100%; }
    .error-msg { margin:0; padding:12px; border-radius:14px; background:#fff0ee; color:#b24331; font-size:14px; }
    @keyframes spin { to { transform:rotate(360deg); } }
    .btn-spinner { display:inline-block; width:14px; height:14px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .6s linear infinite; vertical-align:middle; margin-right:6px; }
    button:disabled { opacity:.65; cursor:not-allowed; }
    /* Success state */
    .success-state { text-align:center; padding:20px 0; }
    .success-icon { display:inline-flex; align-items:center; justify-content:center; width:56px; height:56px; border-radius:50%; background:#e8faf4; color:#0b5f4b; font-size:24px; margin-bottom:16px; }
    .success-state h3 { margin:0 0 10px; font-family:var(--font-display); font-size:22px; }
    .success-state p { margin:0 0 20px; color:var(--body); line-height:1.6; }
    @media (max-width:980px) { .contact-section { grid-template-columns:1fr; } }
  `]
})
export class HelpPageComponent {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);

  readonly faqs = FAQS;
  open: number | null = null;

  form = { name: '', email: '', subject: '', message: '' };

  readonly sending = signal(false);
  readonly submitted = signal(false);
  readonly error = signal('');

  constructor() {
    const user = this.auth.user();
    if (user) {
      this.form.name = user.name;
      this.form.email = user.email ?? '';
    }
  }

  toggle(i: number): void {
    this.open = this.open === i ? null : i;
  }

  submit(): void {
    if (!this.form.name || !this.form.email || !this.form.subject || !this.form.message) {
      this.error.set('Please fill in all fields.');
      return;
    }
    this.sending.set(true);
    this.error.set('');
    this.api.submitContact(this.form).subscribe({
      next: () => {
        this.sending.set(false);
        this.submitted.set(true);
      },
      error: () => {
        this.sending.set(false);
        this.error.set('Failed to send message. Please try again.');
      }
    });
  }

  reset(): void {
    this.submitted.set(false);
    this.form = { name: this.form.name, email: this.form.email, subject: '', message: '' };
  }
}
