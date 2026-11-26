export const environment = {
  production: false,
  apiUrl: 'http://localhost:4000/api',
  // Google OAuth web client ID (Google Cloud Console → Credentials). Empty = Google sign-in hidden.
  googleClientId: '332060708014-349d2nsej5glolgc57rq42k9nmq05bkm.apps.googleusercontent.com',
  // Product features that are built but switched off for now.
  features: {
    // Trip expense tracker / cost splitting — hidden while CoRoute focuses on connecting travellers with hosts.
    expenseSplitting: false
  }
};
