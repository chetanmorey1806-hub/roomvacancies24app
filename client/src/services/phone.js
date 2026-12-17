// Firebase is loaded only when a student verifies a mobile number, so other pages stay light.
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
export const phoneAvailable = Boolean(config.apiKey);

const MESSAGES = {
  'auth/invalid-verification-code': 'That code is not correct.',
  'auth/code-expired': 'This code has expired. Ask for a new one.',
  'auth/too-many-requests': 'Too many tries. Wait a while and try again.',
  'auth/quota-exceeded': 'No more SMS can be sent today. Try again tomorrow.',
  'auth/invalid-phone-number': 'This mobile number is not valid.',
  'auth/captcha-check-failed': 'The security check failed. Open the site at its usual address and try again.',
  'auth/unauthorized-domain': 'SMS codes cannot be sent from this address. Open the site at its usual address.',
  'auth/billing-not-enabled': 'SMS sending is not switched on for this site yet.',
  'auth/network-request-failed': 'No internet connection. Try again.',
};
const explain = (err) => {
  if (import.meta.env.DEV) console.error('Firebase phone error', err);
  const text = MESSAGES[err?.code] ?? 'The code could not be sent. Try again later.';
  // While developing, show Firebase's own code so a setup problem can be told apart.
  return new Error(import.meta.env.DEV && err?.code ? `${text} (${err.code})` : text);
};

let loaded;
const load = () => (loaded ??= Promise.all([import('firebase/app'), import('firebase/auth')]).then(([app, authLib]) => {
  const auth = authLib.getAuth(app.initializeApp(config, 'rv24'));
  auth.languageCode = document.documentElement.lang || 'en';
  return { auth, authLib };
}));

let verifier;
let holder;
// Each try gets a fresh, hidden box for the robot check: reCAPTCHA cannot be drawn twice in one element.
const reset = () => { verifier?.clear(); verifier = null; holder?.remove(); holder = null; };
// Sends the SMS. Returns a function that checks the code and gives back a token for our server.
export async function sendPhoneCode(mobile) {
  const { auth, authLib } = await load();
  try {
    reset();
    holder = document.body.appendChild(document.createElement('div'));
    verifier = new authLib.RecaptchaVerifier(auth, holder, { size: 'invisible' });
    const confirmation = await authLib.signInWithPhoneNumber(auth, `+91${mobile}`, verifier);
    return async (code) => {
      try {
        const { user } = await confirmation.confirm(code);
        const token = await user.getIdToken();
        await authLib.signOut(auth);
        return token;
      } catch (err) { throw explain(err); }
    };
  } catch (err) {
    reset();
    throw explain(err);
  }
}
