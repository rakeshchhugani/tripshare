import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="guest-profile">

      <!-- Hero -->
      <div class="hero">
        <div class="hero-img"></div>
        <div class="hero-text">
          <h1>Welcome to CoRoute 👋</h1>
          <p>Explore amazing trips with awesome people.<br>Login to unlock the full experience.</p>
        </div>
      </div>

      <!-- Value props -->
      <div class="container body-wrap">
        <h2 class="why-heading">Why join CoRoute?</h2>

        <div class="value-list">
          <div class="value-item">
            <div class="value-icon vi-green">🤝</div>
            <div class="value-text">
              <strong>Join group trips</strong>
              <span>Travel with verified hosts and like-minded travelers</span>
            </div>
          </div>
          <div class="value-item">
            <div class="value-icon vi-orange">💰</div>
            <div class="value-text">
              <strong>Share the costs</strong>
              <span>Travel for less by sharing fuel, tolls, and stays with your group</span>
            </div>
          </div>
          <div class="value-item">
            <div class="value-icon vi-purple">👥</div>
            <div class="value-text">
              <strong>Meet like-minded people</strong>
              <span>Connect with travelers who vibe with you</span>
            </div>
          </div>
          <div class="value-item">
            <div class="value-icon vi-blue">🏕️</div>
            <div class="value-text">
              <strong>Host your own trips</strong>
              <span>Share your plan, find co-travelers, and split the journey</span>
            </div>
          </div>
        </div>

        <!-- CTA -->
        <div class="cta-block">
          <a class="button primary cta-btn" routerLink="/auth">Login / Sign up</a>
          <a class="skip-link" routerLink="/discover">Browse trips without logging in</a>
        </div>

        <!-- What you can do -->
        <div class="guest-capabilities">
          <p class="cap-heading">What you can do without an account</p>
          <div class="cap-grid">
            <span class="cap-item">✈️ Explore trips</span>
            <span class="cap-item">🔍 Search & filter</span>
            <span class="cap-item">📋 View trip details</span>
            <span class="cap-item">🗺️ See itinerary</span>
            <span class="cap-item">⭐ Read reviews</span>
            <span class="cap-item">🔗 Share trip links</span>
          </div>
        </div>
      </div>

    </div>
  `,
  styles: [`
    .guest-profile { min-height:100vh; background:var(--bg, #f8fafc); }

    /* Hero */
    .hero { position:relative; height:300px; overflow:hidden; }
    .hero-img {
      position:absolute; inset:0;
      background-image: url('https://images.unsplash.com/photo-1469521669194-babb45599def?auto=format&fit=crop&w=1200&q=80');
      background-size:cover; background-position:center;
    }
    .hero-img::after {
      content:''; position:absolute; inset:0;
      background:linear-gradient(to bottom, rgba(0,0,0,.25) 0%, rgba(0,0,0,.65) 100%);
    }
    .hero-text {
      position:relative; z-index:1;
      height:100%; display:flex; flex-direction:column; justify-content:flex-end;
      padding:0 24px 32px;
    }
    .hero-text h1 { margin:0 0 8px; font-family:var(--font-display); font-size:clamp(26px,5vw,38px); color:#fff; line-height:1.1; }
    .hero-text p { margin:0; color:rgba(255,255,255,.85); font-size:15px; line-height:1.6; }

    /* Body */
    .body-wrap { max-width:520px; margin:0 auto; padding:32px 20px 60px; }

    .why-heading { margin:0 0 24px; font-family:var(--font-display); font-size:22px; color:var(--ink); }

    /* Value list */
    .value-list { display:grid; gap:16px; margin-bottom:36px; }
    .value-item { display:flex; align-items:flex-start; gap:16px; padding:16px; background:#fff; border:1px solid var(--line); border-radius:16px; box-shadow:0 4px 12px rgba(20,69,128,.04); }
    .value-icon { width:44px; height:44px; border-radius:14px; display:flex; align-items:center; justify-content:center; font-size:20px; flex-shrink:0; }
    .vi-green  { background:#e8faf4; }
    .vi-orange { background:#fff3e0; }
    .vi-purple { background:#f3eeff; }
    .vi-blue   { background:#e8f0ff; }
    .value-text { display:flex; flex-direction:column; gap:3px; }
    .value-text strong { font-size:15px; font-weight:800; color:var(--ink); }
    .value-text span { font-size:13px; color:var(--body); line-height:1.5; }

    /* CTA */
    .cta-block { display:flex; flex-direction:column; align-items:stretch; gap:14px; margin-bottom:36px; }
    .cta-btn { text-align:center; padding:16px; font-size:16px; font-weight:800; border-radius:14px; }
    .skip-link { text-align:center; font-size:14px; color:var(--blue); font-weight:600; text-decoration:none; padding:4px 0; }
    .skip-link:hover { text-decoration:underline; }

    /* Guest capabilities */
    .guest-capabilities { background:#fff; border:1px solid var(--line); border-radius:16px; padding:20px; }
    .cap-heading { margin:0 0 14px; font-size:13px; font-weight:800; color:var(--body); text-transform:uppercase; letter-spacing:.5px; }
    .cap-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
    .cap-item { font-size:13px; color:var(--ink); font-weight:500; }

    @media (max-width:400px) {
      .cap-grid { grid-template-columns:1fr; }
    }
  `]
})
export class GuestProfilePageComponent {}
