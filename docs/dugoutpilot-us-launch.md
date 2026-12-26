# Dugout Pilot web and iOS launch

Use the Dugout Pilot Expo project and Supabase project `rlxscbutvxvsijgtcrbq`. The website and iOS preview use the same accounts and teams. A coach invitation opens `dugout-pilot.expo.app/team-join` with the code filled in. Directors can open Organizations at `dugout-pilot.expo.app/organizations`.

## 1. Configure verification emails in Supabase

1. In your email provider, verify a sending domain and add the DNS records it supplies in GoDaddy. You can use a dedicated sending subdomain if your provider supports it.
2. In Supabase **Authentication → SMTP Settings**, enable custom SMTP. Enter the provider's host, port, username, password and verified sender address. Keep the SMTP password in Supabase.
3. In **Authentication → Sign In / Providers → Email**, allow sign-ups and keep **Confirm email** on. The signup screen supports six- and eight-digit email verification codes.
4. In **Authentication → Email Templates → Confirm signup**, set the subject to **Your Dugout Pilot verification code** and use this HTML:

   ```html
   <h2>Verify your Dugout Pilot email</h2>
   <p>Enter this code in Dugout Pilot to finish creating your account.</p>
   <p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
   <p>If you didn't sign up for Dugout Pilot, you can ignore this email.</p>
   ```

5. In **Authentication → URL Configuration**, set the Site URL to `https://dugout-pilot.expo.app` if that is the desired default for any existing email links. The typed confirmation code works without an added redirect URL. Check existing auth emails and redirect settings before removing any entries.

Switch the email template when the new app and website are available. Older iOS builds expect a confirmation link.

## 2. Deploy the website to Expo Hosting

This deployment uses the Expo production URL. In the Dugout Pilot repo, confirm that your existing project is linked using `npx eas-cli@latest project:info`. If it is unlinked, run `npx eas-cli@latest init` and select your existing Dugout Pilot project. Your local `.env` needs `EXPO_PUBLIC_SUPABASE_URL=https://rlxscbutvxvsijgtcrbq.supabase.co` and the project's `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

```bash
git pull --ff-only origin feat/supabase-auth
npm ci
npx expo export --platform web
npx eas-cli@latest deploy --prod
```

Open the production URL after deployment. The link [Director Organizations](https://dugout-pilot.expo.app/organizations) opens the Organizations screen after sign-in. Coach invitations use the same host, with their invite code in the URL fragment.

## 3. Build and test iOS

```bash
npx eas-cli@latest build --platform ios --profile preview
```

- From Home, add a dated game. Open Lineups and select **… → Game notes** on the game card. Enter notes, save, switch games and return. Check the notes on a second device with access when available.
- For a coach who already has a confirmed account, use the email on that account. Use **Create invite link**, then **Copy invite link** or **Share invite link** to send it. The coach signs in and either opens the invitation link or pastes it under **Teams → Join Team**, then taps **Accept invitation**. Each link is tied to the invited email, expires in seven days, and can grant access once. Revoking the link removes it from Recent invitations.
- From a team-owner account, create an invitation for a fresh address. Open the share link in a private browser, create the invited account, verify its email using the code and accept the invitation. Test an invalid email code, resend, and an invitation opened under a different address.
- On the test account, go to **Account → Account security → Set up authenticator**. Add the time-based setup key to an authenticator app, verify it, and sign out. Sign back in, try an incorrect code, then enter the current code. Repeat in a private browser to validate the hosted flow.
- In the director site, verify a connected team's roster and player stats. **Manage roster** appears for users with a coaching membership, with the existing team write permissions. Check that a different account cannot open the organization by pasting its dashboard URL.

MFA enrollment is optional. The app and website challenge enrolled accounts after password sign-in. Existing database policies and direct API permissions are unchanged by this release. Account recovery for a lost authenticator is handled separately.
