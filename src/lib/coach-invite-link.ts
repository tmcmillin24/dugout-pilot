export function validCoachCode(code: unknown): code is string {
  return typeof code === 'string' && /^[a-f0-9]{64}$/i.test(code.trim());
}

export function coachInviteLink(code: string): string {
  return `https://dugout-pilot.expo.app/team-join#invite=${encodeURIComponent(code.trim())}`;
}

export function coachCodeFromFragment(fragment: string): string {
  const code = new URLSearchParams(fragment.replace(/^#/, '')).get('invite');
  return validCoachCode(code) ? code.trim() : '';
}
