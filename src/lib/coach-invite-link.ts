export const coachInviteOrigin = 'https://dugout-pilot.expo.app';

export function validCoachCode(code: unknown): code is string {
  return typeof code === 'string' && /^[a-f0-9]{64}$/i.test(code.trim());
}

export function coachInviteLink(code: string): string {
  return `${coachInviteOrigin}/team-join#invite=${encodeURIComponent(code.trim())}`;
}

export function coachCodeFromFragment(fragment: string): string {
  const code = new URLSearchParams(fragment.replace(/^#/, '')).get('invite');
  return validCoachCode(code) ? code.trim() : '';
}

export function coachCodeFromInput(input: string): string {
  const value = input.trim();
  if (validCoachCode(value)) return value;
  try {
    const link = new URL(value);
    if (link.origin !== coachInviteOrigin || link.pathname !== '/team-join') return '';
    return coachCodeFromFragment(link.hash);
  } catch {
    return '';
  }
}
