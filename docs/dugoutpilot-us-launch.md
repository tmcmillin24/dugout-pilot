# Dugout Pilot web and iOS launch

Use the Dugout Pilot Expo project and Supabase project `rlxscbutvxvsijgtcrbq`. The website and iOS preview use the same accounts and teams. A coach invitation opens `dugout-pilot.expo.app/team-join` with the code filled in. Directors can open Organizations at `dugout-pilot.expo.app/organizations`.

## 1. Configure signup and password reset emails in Supabase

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

5. In **Authentication → Email Templates → Reset password**, set the subject to **Your Dugout Pilot password reset code** and use this HTML:

   ```html
   <h2>Reset your Dugout Pilot password</h2>
   <p>Enter this code on the Forgot password screen in the app or on the website.</p>
   <p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
   <p>If you didn't request this reset, you can ignore this email.</p>
   ```

6. In **Authentication → URL Configuration**, set the Site URL to `https://dugout-pilot.expo.app` if that is the desired default for any existing email links. The signup and recovery codes work without an added redirect URL. Check existing auth emails and redirect settings before removing any entries.

Test signup and password reset with an external mailbox after deploying. Supabase’s built-in sender is restricted to project team addresses, so configure custom SMTP for coaches and other users.

## Apply the coach invite migration

In the Dugout Pilot Supabase project (`rlxscbutvxvsijgtcrbq`), open **SQL Editor → New query** and run the contents of `supabase/migrations/202612260001_coach_invite_links.sql` before deploying the website or installing the updated app.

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
- In **Teams → Manage → Coach Access**, choose **Create invite link** and share it by text. Open it with an existing coach account that has verified its email. The website should add the account to the team automatically.
- Generate a separate invite and open it in a private browser. Create an account, verify its email with the code, and check that the team opens automatically. Try a revoked link or a link already claimed by a different account. Links can be claimed once and expire after seven days. Previously issued email-specific invitations still require the invited email.
- From the website and the app, create a test account and verify its email. Sign out, select **Forgot password?**, enter the reset code, and sign in with the new password. Repeat with an authenticator enrolled.
- On the test account, go to **Account → Account security → Set up authenticator**. Add the time-based setup key to an authenticator app, verify it, and sign out. Sign back in, try an incorrect code, then enter the current code. Repeat in a private browser to validate the hosted flow.
- In the director site, verify a connected team's roster and player stats. **Manage roster** appears for users with a coaching membership, with the existing team write permissions. Check that a different account cannot open the organization by pasting its dashboard URL.

MFA enrollment is optional. The app and website challenge enrolled accounts after password sign-in. Existing database policies and direct API permissions are unchanged by this release. Account recovery for a lost authenticator is handled separately.
