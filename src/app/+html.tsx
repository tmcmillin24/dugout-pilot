import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';
import { coachInviteOrigin } from '@/lib/coach-invite-link';

const description = 'Sign in or create an account to join your team on Dugout Pilot.';

export default function RootHtml({ children }: PropsWithChildren) {
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } = useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Dugout Pilot" />
        <meta property="og:title" content="Dugout Pilot" />
        <meta property="og:description" content={description} />
        <meta property="og:image" content={`${coachInviteOrigin}/dugout-app-icon.png`} />
        <meta property="og:image:width" content="1024" />
        <meta property="og:image:height" content="1024" />
        <meta property="og:image:alt" content="Dugout Pilot app icon" />
        <meta name="twitter:card" content="summary" />
        <ScrollViewStyleReset />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
