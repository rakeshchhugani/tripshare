import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Capacitor } from '@capacitor/core';
import { environment } from '../../environments/environment';

const GIS_SRC = 'https://accounts.google.com/gsi/client';

declare global {
  interface Window { google?: any }
}

/** Google Identity Services (web). Renders Google's official button and hands back an ID token,
 *  which the server verifies at POST /auth/google. Not available inside the Android app —
 *  Google blocks its web sign-in in embedded WebViews, so native needs a separate plugin. */
@Injectable({ providedIn: 'root' })
export class GoogleAuthService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private scriptPromise: Promise<void> | null = null;

  get available(): boolean {
    return this.isBrowser && !!environment.googleClientId && !Capacitor.isNativePlatform();
  }

  async renderButton(host: HTMLElement, onCredential: (idToken: string) => void, text: 'signin_with' | 'signup_with' | 'continue_with' = 'continue_with'): Promise<void> {
    if (!this.available) return;
    await this.loadScript();
    const gis = window.google!.accounts.id;
    gis.initialize({
      client_id: environment.googleClientId,
      callback: (response: { credential?: string }) => {
        if (response.credential) onCredential(response.credential);
      },
      ux_mode: 'popup',
      cancel_on_tap_outside: true
    });
    host.innerHTML = '';
    gis.renderButton(host, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text,
      logo_alignment: 'left',
      width: Math.min(Math.max(host.clientWidth, 200), 400)
    });
  }

  private loadScript(): Promise<void> {
    if (window.google?.accounts?.id) return Promise.resolve();
    this.scriptPromise ??= new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        this.scriptPromise = null;
        reject(new Error('Failed to load Google sign-in.'));
      };
      document.head.appendChild(script);
    });
    return this.scriptPromise;
  }
}
