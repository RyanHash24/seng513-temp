export type PublicAuthPage = 'home' | 'login' | 'signup';
type AuthScreen = PublicAuthPage | 'plan' | 'connect';
type Navigation = { screen: AuthScreen; history: PublicAuthPage[] };
type Action = { type: 'navigate'; screen: PublicAuthPage } | { type: 'replace'; screen: PublicAuthPage } | { type: 'reset'; screen: AuthScreen } | { type: 'back' };

export function initialAuthNavigation(hash: string): Navigation {
  if (hash === '#google-signup') return { screen: 'signup', history: [] };
  if (hash === '#onboarding') return { screen: 'plan', history: [] };
  return { screen: hash.startsWith('#google-') ? 'login' : 'home', history: [] };
}

export function authNavigation(state: Navigation, action: Action): Navigation {
  if (action.type === 'back') return { screen: state.history.at(-1) ?? 'home', history: state.history.slice(0, -1) };
  if (action.type === 'replace') return { ...state, screen: action.screen };
  if (action.type === 'reset' || action.screen === 'home') return { screen: action.screen, history: [] };
  if (state.screen === action.screen) return state;
  const previous = state.screen === 'connect' || state.screen === 'plan' ? 'home' : state.screen;
  return { screen: action.screen, history: [...state.history, previous] };
}

export function authBackLabel(history: PublicAuthPage[]) {
  const labels = { home: 'Back to home', login: 'Back to log in', signup: 'Back to create account' };
  return labels[history.at(-1) ?? 'home'];
}
