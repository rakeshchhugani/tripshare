import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LEGAL_DOCS, LegalDocKey } from '../legal/legal-content';
import { LEGAL_INFO } from '../legal/legal-info';
import { SeoService } from '../services/seo.service';

/** Terms, Privacy, Refund policy (route data `doc`) and the Contact page (`doc: 'contact'`). */
@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="container section">
      <article class="legal" *ngIf="doc as d; else contactTpl">
        <span class="eyebrow">Legal</span>
        <h1>{{ d.title }}</h1>
        <p class="meta">Effective {{ info.effectiveDate }}</p>
        <p class="summary">{{ d.summary }}</p>
        <section *ngFor="let s of d.sections" class="block">
          <h2 *ngIf="s.heading">{{ s.heading }}</h2>
          <p *ngFor="let p of s.paragraphs">{{ p }}</p>
          <ul *ngIf="s.bullets?.length"><li *ngFor="let b of s.bullets">{{ b }}</li></ul>
        </section>
        <nav class="legal-nav" aria-label="Other policies">
          <a routerLink="/terms" *ngIf="key !== 'terms'">Terms of Service</a>
          <a routerLink="/privacy" *ngIf="key !== 'privacy'">Privacy Policy</a>
          <a routerLink="/refund-policy" *ngIf="key !== 'refunds'">Refund & Cancellation</a>
          <a routerLink="/contact">Contact us</a>
        </nav>
      </article>

      <ng-template #contactTpl>
        <article class="legal">
          <span class="eyebrow">Contact</span>
          <h1>Contact us</h1>
          <p class="summary">Questions about a trip, your account or a payment? We're here to help.</p>
          <dl class="contact-grid">
            <div><dt>Email</dt><dd><a [href]="'mailto:' + info.supportEmail">{{ info.supportEmail }}</a></dd></div>
            <div><dt>Phone</dt><dd><a [href]="'tel:' + info.supportPhone.replace(' ', '')">{{ info.supportPhone }}</a></dd></div>
            <div><dt>Support hours</dt><dd>{{ info.supportHours }}</dd></div>
            <div><dt>Operated by</dt><dd>{{ info.operatorName }}</dd></div>
            <div class="wide"><dt>Address</dt><dd>{{ info.address }}</dd></div>
          </dl>
          <section class="block">
            <h2>Grievance Officer</h2>
            <p>For complaints about content, safety or your personal data, write to {{ info.grievanceOfficer.name }} at
              <a [href]="'mailto:' + info.grievanceOfficer.email">{{ info.grievanceOfficer.email }}</a>.
              We acknowledge complaints within 24 hours and aim to resolve them within 15 days.</p>
          </section>
          <section class="block">
            <h2>In an emergency</h2>
            <p>Call 112 first. During a trip you can also use the SOS button on the trip page to alert your emergency contact.</p>
          </section>
          <p class="help-link">Looking for answers? Visit <a routerLink="/help">Help & Support</a>.</p>
        </article>
      </ng-template>
    </section>
  `,
  styles: [`
    .section { padding:48px 0 64px; }
    .legal { max-width:760px; margin:0 auto; }
    .eyebrow { display:inline-block; margin-bottom:14px; padding:7px 12px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:12px; font-weight:800; }
    h1 { margin:0 0 6px; font-family:var(--font-display); font-size:clamp(28px,4vw,40px); line-height:1.1; }
    .meta { margin:0 0 18px; color:var(--body); font-size:13px; }
    .summary { margin:0 0 28px; padding:16px 18px; border-radius:16px; background:var(--soft); color:var(--ink); font-size:15px; line-height:1.6; }
    .block { margin-bottom:22px; }
    h2 { margin:0 0 8px; font-size:17px; color:var(--ink); }
    p, li { color:var(--body); font-size:15px; line-height:1.7; }
    p { margin:0 0 10px; }
    ul { margin:0 0 10px; padding-left:20px; }
    li { margin-bottom:6px; }
    a { color:var(--blue); font-weight:700; text-decoration:none; }
    a:hover { text-decoration:underline; }
    .legal-nav { display:flex; flex-wrap:wrap; gap:10px 18px; margin-top:32px; padding-top:20px; border-top:1px solid var(--line); font-size:14px; }
    .contact-grid { display:grid; grid-template-columns:1fr 1fr; gap:14px; margin:0 0 28px; }
    .contact-grid div { padding:16px 18px; border:1px solid var(--line); border-radius:16px; background:#fff; }
    .contact-grid .wide { grid-column:1 / -1; }
    dt { margin-bottom:4px; color:var(--body); font-size:12px; font-weight:800; text-transform:uppercase; letter-spacing:.04em; }
    dd { margin:0; color:var(--ink); font-size:15px; font-weight:600; word-break:break-word; }
    .help-link { margin-top:24px; }
    @media (max-width:640px) {
      .section { padding:28px 0 40px; }
      .contact-grid { grid-template-columns:1fr; }
    }
  `]
})
export class LegalPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly info = LEGAL_INFO;
  protected readonly key = this.route.snapshot.data['doc'] as LegalDocKey | 'contact';
  protected readonly doc = this.key === 'contact' ? null : LEGAL_DOCS[this.key];

  constructor() {
    inject(SeoService).set({
      title: this.doc?.title ?? 'Contact us',
      description: this.doc?.summary ?? 'Contact the CoRoute team for help with trips, accounts and payments.',
      path: this.router.url.split('?')[0]
    });
  }
}
