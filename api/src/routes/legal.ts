import { Hono } from 'hono';

/**
 * Public legal pages for the Credence mobile app.
 *
 * These are intentionally unauthenticated plain-HTML pages so that they can be
 * linked from the Play Store listing and opened in any browser.
 *
 *   GET /legal/privacy
 *   GET /legal/terms
 */

const COMPANY = 'Effervetech Company Limited';
const PRODUCT = 'Credence';
const LAST_UPDATED = '10 December 2026';
const SUPPORT_EMAIL = 'support@effervetech.com';

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} &middot; ${PRODUCT}</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 2rem 1.25rem 4rem;
    font: 16px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #1f2933;
    background: #ffffff;
  }
  main { max-width: 46rem; margin: 0 auto; }
  h1 { font-size: 1.75rem; line-height: 1.25; margin: 0 0 0.25rem; }
  h2 { font-size: 1.15rem; margin: 2rem 0 0.5rem; }
  h3 { font-size: 1rem; margin: 1.25rem 0 0.35rem; }
  p, li { margin: 0.6rem 0; }
  ul { padding-left: 1.25rem; }
  .meta { color: #616e7c; font-size: 0.9rem; margin-bottom: 2rem; }
  a { color: #0b6bcb; }
  hr { border: 0; border-top: 1px solid #e4e7eb; margin: 2.5rem 0; }
  footer { margin-top: 3rem; color: #616e7c; font-size: 0.9rem; }
  @media (prefers-color-scheme: dark) {
    body { color: #e4e7eb; background: #111827; }
    .meta, footer { color: #9aa5b1; }
    a { color: #63b3ed; }
    hr { border-top-color: #2d3748; }
  }
</style>
</head>
<body>
<main>
${body}
<footer>
  <p>&copy; ${new Date().getFullYear()} ${COMPANY}. All rights reserved.</p>
</footer>
</main>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Privacy Policy
// ---------------------------------------------------------------------------

const privacyBody = `
<h1>Privacy Policy</h1>
<p class="meta">${PRODUCT} mobile app &middot; Last updated: ${LAST_UPDATED}</p>

<p>This Privacy Policy explains how ${COMPANY} ("we", "us", "our") collects, uses,
stores and shares personal information when you use the ${PRODUCT} mobile
application (the "App"). It applies to members of savings and credit schemes
whose records are made available through the App.</p>

<p>We are the data controller for the personal information described here. If you
have questions, contact us at <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>

<h2>1. Information we collect</h2>

<h3>Information you provide</h3>
<ul>
  <li><strong>Account credentials</strong> &ndash; your account number and password.</li>
  <li><strong>Contact and identity details</strong> &ndash; name, phone number, email address,
      residential address and other identifiers held in your scheme record.</li>
  <li><strong>Support communications</strong> &ndash; messages you send to us and the information
      they contain.</li>
</ul>

<h3>Information about your membership</h3>
<ul>
  <li><strong>Financial records</strong> &ndash; deposits, withdrawals, loan amounts, interest,
      repayments, payouts (fund distributions), outstanding balances and transaction dates.</li>
  <li><strong>Notification preferences</strong> &ndash; which alerts you have enabled or disabled.</li>
</ul>

<h3>Information collected automatically</h3>
<ul>
  <li><strong>Device and app data</strong> &ndash; device model, operating system version, app
      version and language settings.</li>
  <li><strong>Push notification identifiers</strong> &ndash; a OneSignal subscription identifier
      and the push token issued by your device, used only to deliver notifications.</li>
  <li><strong>Technical logs</strong> &ndash; IP address, request times and error information used
      for security, diagnostics and abuse prevention.</li>
</ul>

<p>We do not collect your precise location, contacts, photos, microphone or camera data.</p>

<h2>2. How we use your information</h2>
<ul>
  <li>To authenticate you and keep your session secure.</li>
  <li>To display your balances, transactions, loans and repayment history.</li>
  <li>To send notifications you have asked for, such as deposit, withdrawal, loan and
      repayment alerts and reminders.</li>
  <li>To maintain, troubleshoot and improve the App.</li>
  <li>To detect and prevent fraud, unauthorised access and misuse.</li>
  <li>To respond to your support requests.</li>
  <li>To comply with legal and regulatory obligations.</li>
</ul>

<h2>3. Legal basis</h2>
<p>We process personal information because it is necessary to perform our agreement
with you (providing the App and your membership records), because we have a legitimate
interest in keeping the service secure and reliable, because you have consented where
we ask for it (for example, push notifications), and because the law requires it.
We process personal data in accordance with the Data Protection Act, 2012 (Act 843)
of Ghana.</p>

<h2>4. Sharing your information</h2>
<p>We do not sell your personal information. We share it only as follows:</p>
<ul>
  <li><strong>Your scheme or cooperative</strong> &ndash; the administrators responsible for the
      records shown in the App.</li>
  <li><strong>Service providers</strong> &ndash; hosting and database providers, and OneSignal for
      push notification delivery. They may process data only on our instructions.</li>
  <li><strong>Legal and safety</strong> &ndash; where required by law, court order or a competent
      authority, or to protect the rights and safety of members and the public.</li>
  <li><strong>Business transfers</strong> &ndash; if the service is reorganised or transferred, subject
      to equivalent protection of your information.</li>
</ul>

<h2>5. Retention</h2>
<p>We keep personal information for as long as your membership is active and afterwards
for as long as needed to meet legal, accounting and record-keeping requirements. Financial
records are typically retained for at least six (6) years after the end of the relevant
financial year. When information is no longer needed, we delete it or make it anonymous.</p>

<h2>6. Security</h2>
<p>We use industry-standard measures including encrypted connections (HTTPS), hashed
passwords, short-lived access tokens, access controls and monitoring. No method of
transmission or storage is completely secure, but we work to protect your information
and to respond promptly to incidents.</p>

<h2>7. Your rights</h2>
<p>Subject to applicable law, you may ask us to:</p>
<ul>
  <li>confirm what personal information we hold about you and provide a copy;</li>
  <li>correct information that is inaccurate or incomplete;</li>
  <li>delete information that we no longer have a lawful reason to keep;</li>
  <li>restrict or object to certain processing;</li>
  <li>withdraw consent for push notifications (you can also do this in the App settings);</li>
  <li>complain to the Data Protection Commission of Ghana.</li>
</ul>
<p>To exercise these rights, email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.
We may need to verify your identity before acting on a request and will respond within
the period required by law.</p>

<h2 id="deleting-your-account">8. Deleting your account</h2>
<p>The App does not currently include an in-app account deletion button. To request
deletion of your account and associated personal information, email
<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> from the address on file, or
contact your scheme administrator, and include your account number. We will verify your
identity and delete or anonymise your personal information within 30 days, except where
we must keep it to comply with legal, financial-record or dispute-resolution obligations.
Deleting your account ends your access to the App and to push notifications.
Full details: <a href="/legal/account-deletion">Account deletion request</a>.</p>

<h2>9. Children</h2>
<p>The App is intended for members aged 18 and over. We do not knowingly collect personal
information from children. If you believe a child has provided information, contact us and
we will delete it.</p>

<h2>10. International transfers</h2>
<p>Some service providers may process data outside Ghana. Where that happens, we take
steps to ensure your information receives an adequate level of protection as required by
applicable law.</p>

<h2>11. Changes to this policy</h2>
<p>We may update this Privacy Policy from time to time. The "Last updated" date at the
top shows when it changed. Material changes will be communicated through the App or by
other reasonable means.</p>

<h2>12. Contact</h2>
<p>${COMPANY}<br>
Privacy enquiries: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a><br>
Support: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p>
`;

// ---------------------------------------------------------------------------
// Terms of Service
// ---------------------------------------------------------------------------

const termsBody = `
<h1>Terms of Service</h1>
<p class="meta">${PRODUCT} mobile app &middot; Last updated: ${LAST_UPDATED}</p>

<p>These Terms of Service ("Terms") govern your use of the ${PRODUCT} mobile
application (the "App") provided by ${COMPANY} ("we", "us", "our"). By
downloading, installing or using the App, you agree to these Terms. If you do not
agree, do not use the App.</p>

<h2>1. About the App</h2>
<p>The App is a member portal. It lets you view records maintained by your savings
and credit scheme or cooperative, including deposits, withdrawals, loans, repayments,
payouts, balances and notifications. The App does not itself accept deposits, lend
money or move funds. It is not a bank and does not provide financial, investment, tax
or legal advice.</p>

<h2>2. Eligibility and your account</h2>
<ul>
  <li>You must be a registered member of a participating scheme and at least 18 years old.</li>
  <li>You must provide accurate information and keep it up to date.</li>
  <li>You are responsible for keeping your account number and password confidential and
      for all activity carried out through your account.</li>
  <li>You must tell us immediately if you suspect unauthorised access.</li>
  <li>We may suspend or restrict access where we reasonably believe there is a security
      risk, misuse, or a breach of these Terms.</li>
</ul>

<h2>3. Records and balances</h2>
<p>Information shown in the App is a reflection of records maintained by your scheme and
may be delayed while records are synchronised. In the event of a discrepancy, the records
held by your scheme prevail, subject to your right to dispute them through the scheme's
official process. Always check official statements and receipts for final figures.</p>

<h2>4. Acceptable use</h2>
<p>You agree not to:</p>
<ul>
  <li>use the App for any unlawful purpose or in breach of these Terms;</li>
  <li>attempt to access another member's account or data;</li>
  <li>probe, scan, disrupt or overload the App, its servers or networks;</li>
  <li>reverse engineer, decompile or copy the App except as permitted by law;</li>
  <li>upload malicious code or use automated means to scrape or harvest data;</li>
  <li>impersonate any person or misrepresent your affiliation.</li>
</ul>

<h2>5. Push notifications</h2>
<p>If you enable notifications, you consent to receive alerts about account activity on
your device. You can change your preferences in the App settings or in your device
settings. Notifications are a convenience and may be delayed or lost; they are not a
substitute for checking your records or official statements.</p>

<h2>6. Availability and changes</h2>
<p>We aim to keep the App available, but we do not guarantee uninterrupted or error-free
service. We may modify, suspend or discontinue features, and may perform maintenance,
without liability. We may update the App from time to time and you may need to install
updates to continue using it.</p>

<h2>7. Third-party services</h2>
<p>The App relies on third-party services (for example, push notification delivery and
app distribution). Their own terms and privacy policies may apply. We are not responsible
for third-party services we do not control.</p>

<h2>8. Intellectual property</h2>
<p>The App, including its software, design, text, graphics and logos, is owned by us or
our licensors and is protected by law. You receive a limited, non-exclusive, non-transferable,
revocable licence to use the App for your personal, non-commercial use in accordance with
these Terms.</p>

<h2>9. Disclaimers</h2>
<p>To the maximum extent permitted by law, the App is provided "as is" and "as available",
without warranties of any kind, whether express or implied, including fitness for a
particular purpose, accuracy or non-infringement. Nothing in these Terms limits rights
that cannot be limited under applicable law.</p>

<h2>10. Limitation of liability</h2>
<p>To the maximum extent permitted by law, we are not liable for indirect, incidental,
special, consequential or punitive damages, or for loss of profits, data, goodwill or
opportunity, arising from your use of or inability to use the App. Where liability cannot
be excluded, our total liability is limited to the amount you paid us, if any, for use of
the App in the twelve months before the claim.</p>

<h2>11. Termination</h2>
<p>You may stop using the App at any time and may request deletion of your account as
described in our Privacy Policy. We may suspend or terminate your access if you breach
these Terms, if required by law, or if your membership ends. Provisions that by their
nature should survive termination will continue to apply.</p>

<h2>12. Governing law and disputes</h2>
<p>These Terms are governed by the laws of the Republic of Ghana. Before starting formal
proceedings, you agree to contact us so that we can try to resolve the matter informally.
Any dispute that cannot be resolved amicably will be subject to the exclusive jurisdiction
of the courts of Ghana.</p>

<h2>13. Changes to these Terms</h2>
<p>We may update these Terms from time to time. The "Last updated" date shows when they
changed. Continued use of the App after changes take effect means you accept the updated
Terms.</p>

<h2>14. Contact</h2>
<p>${COMPANY}<br>
Email: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p>
`;

// ---------------------------------------------------------------------------
// Account deletion request
// ---------------------------------------------------------------------------

const accountDeletionBody = `
<h1>Account Deletion Request</h1>
<p class="meta">${PRODUCT} mobile app &middot; Last updated: ${LAST_UPDATED}</p>

<p>You can ask us to delete your ${PRODUCT} account and the personal information linked
to it. The App does not currently have an in-app delete button, so requests are handled
by our support team.</p>

<h2>How to request deletion</h2>
<ol>
  <li>Email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> from the email address
      registered on your account, or contact your scheme administrator.</li>
  <li>Use the subject line <strong>Account deletion request</strong>.</li>
  <li>Include your <strong>account number</strong> and full name so we can locate and verify
      your account.</li>
  <li>If we cannot verify your identity, we may ask for additional information before
      proceeding.</li>
</ol>

<h2>What happens next</h2>
<ul>
  <li>We acknowledge your request and verify your identity.</li>
  <li>We delete or anonymise your personal information within <strong>30 days</strong>.</li>
  <li>We confirm by email when the request has been completed.</li>
</ul>

<h2>What is deleted</h2>
<ul>
  <li>Your login credentials and active sessions.</li>
  <li>Your contact and identity details held for the App.</li>
  <li>Your push notification subscription and notification preferences.</li>
</ul>

<h2>What may be retained</h2>
<p>We may keep financial and transaction records where the law, accounting rules or the
resolution of a dispute requires it. Retained records are limited to what is necessary and
kept only for the required period (normally at least six years for financial records).
Once that period ends, the records are deleted or anonymised.</p>

<h2>Effect of deletion</h2>
<p>Deleting your account ends your access to the App, including balances, transaction
history and push notifications. It does not cancel any loan, savings or membership
obligation you have with your scheme; contact your scheme administrator about those
separately.</p>

<h2>Contact</h2>
<p>${COMPANY}<br>
Email: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p>
`;

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

const router = new Hono();

router.get('/legal', (c) => {
  c.header('Cache-Control', 'no-cache, must-revalidate');
  return c.html(
    page(
      'Legal',
      `<h1>Legal</h1>
<p class="meta">${PRODUCT} &middot; Last updated: ${LAST_UPDATED}</p>
<ul>
  <li><a href="/legal/privacy">Privacy Policy</a></li>
  <li><a href="/legal/terms">Terms of Service</a></li>
  <li><a href="/legal/account-deletion">Account Deletion Request</a></li>
</ul>`,
    ),
  );
});

router.get('/legal/privacy', (c) => {
  c.header('Cache-Control', 'no-cache, must-revalidate');
  return c.html(page('Privacy Policy', privacyBody));
});

router.get('/legal/terms', (c) => {
  c.header('Cache-Control', 'no-cache, must-revalidate');
  return c.html(page('Terms of Service', termsBody));
});

router.get('/legal/account-deletion', (c) => {
  c.header('Cache-Control', 'no-cache, must-revalidate');
  return c.html(page('Account Deletion Request', accountDeletionBody));
});

export { router as legalRouter };
