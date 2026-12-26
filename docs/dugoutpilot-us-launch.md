# Dugout Pilot launch at dugoutpilot.us

Use the Dugout Pilot Expo project and Supabase project `rlxscbutvxvsijgtcrbq`. The website and iOS preview use the same accounts and teams. A coach invitation opens `dugoutpilot.us/team-join` with the code filled in. The director website opens at `director.dugoutpilot.us`.

## 1. Configure verification emails in Supabase

1. In your email provider, verify a sending domain and add the DNS records it supplies in GoDaddy. You can use a dedicated sending subdomain if your provider supports it.
2. In Supabase **Authentication → SMTP Settings**, enable custom SMTP. Enter the provider's host, port, username, password and verified sender address. Keep the SMTP password in Supabase.
3. In **Authentication → Sign In / Providers → Email**, allow sign-ups and keep **Confirm email** on. Use a six-digit email OTP if the project exposes OTP length settings.
4. In **Authentication → Email Templates → Confirm signup**, set the subject to **Your Dugout Pilot verification code** and use this HTML:

   ```html
   <h2>Verify your Dugout Pilot email</h2>
   <p>Enter this code in Dugout Pilot to finish creating your account.</p>
   <p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
   <p>If you didn't sign up for Dugout Pilot, you can ignore this email.</p>
   ```

5. In **Authentication → URL Configuration**, set the Site URL to `https://dugoutpilot.us` once it is live. The app's typed email confirmation code does not require a redirect allowlist entry for either site. Check existing auth emails and redirect settings before removing any entries.

Switch the email template when the new app and website are available. Older iOS builds expect a confirmation link.

## 2. Deploy the website to Expo Hosting

Custom domains require a paid Expo Hosting plan. In the Dugout Pilot repo, confirm that your existing project is linked using `npx eas-cli@latest project:info`. If it is unlinked, run `npx eas-cli@latest init` and select your existing Dugout Pilot project. Your local `.env` needs `EXPO_PUBLIC_SUPABASE_URL=https://rlxscbutvxvsijgtcrbq.supabase.co` and the project's `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

```bash
git pull --ff-only origin feat/supabase-auth
npm ci
npx expo export --platform web
npx eas-cli@latest deploy --prod
```

Note the deployment ID from the URL or the Expo Hosting dashboard. Assign the same deployment the `director` alias:

```bash
npx eas-cli@latest deploy:alias --alias director --id YOUR_DEPLOYMENT_ID
```

Replace `YOUR_DEPLOYMENT_ID` with the actual ID. On later releases, point the `director` alias at the new production deployment too.

## 3. Connect the domain in GoDaddy

1. Open **Dugout Pilot → Hosting → Settings** in the Expo dashboard. Enter **dugoutpilot.us** as the custom domain.
2. In **GoDaddy → Domain Portfolio → dugoutpilot.us → DNS**, add all three records exactly as Expo lists them. Expo supplies one ownership record, one certificate validation record and one routing record. Enter the Name relative to `dugoutpilot.us` in GoDaddy and use `@` for the apex. If the apex already points to a website, confirm that you want to move it before replacing that routing record. Keep unrelated mail records.
3. Add a **CNAME** with Name **director** and Value **origin.expo.app** for the alias. Return to Expo Hosting to check domain verification and certificate activation.
4. Open `https://dugoutpilot.us` and `https://director.dugoutpilot.us` in a private browser window. The director site should take a signed-in user to Organizations. Open or create an organization there, then use its team code to connect a team from **Team Details**.

## 4. Build and test iOS

```bash
npx eas-cli@latest build --platform ios --profile preview
```

- From Home, add a dated game. Enter notes, save, switch games and return. Check the notes on a second device with access when available.
- From a team-owner account, create an invitation for a fresh address. Open the share link in a private browser, create the invited account, verify its email using the code and accept the invitation. Test an invalid email code, resend, and an invitation opened under a different address.
- On the test account, go to **Account → Account security → Set up authenticator**. Add the time-based setup key to an authenticator app, verify it, and sign out. Sign back in, try an incorrect code, then enter the current code. Repeat in a private browser to validate the hosted flow.
- In the director site, verify a connected team's roster and player stats. **Manage roster** appears for users with a coaching membership, with the existing team write permissions. Check that a different account cannot open the organization by pasting its dashboard URL.

MFA enrollment is optional. The app and website challenge enrolled accounts after password sign-in. Existing database policies and direct API permissions are unchanged by this release. Account recovery for a lost authenticator is handled separately.
