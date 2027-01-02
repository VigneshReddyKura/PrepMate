# Email and Google sign-in setup

These settings live in Supabase and Google. The code cannot change them. Release the new website and backend first, because the new email template links to pages that only exist there.

Never put an SMTP password or a Google client secret in this repository or in a chat.

## 1. Send email through your own sender

Supabase's built-in sender only delivers to members of your Supabase team, and only 2 emails an hour. Students need a custom sender.

1. Create an account with an email service such as Resend, Brevo or Amazon SES, and verify your sender. A domain you own gives the best delivery.
2. In Supabase, open **Authentication > Emails > SMTP Settings** and turn on **Custom SMTP**. Enter the host, port, username, password and sender address from the email service.
3. Open **Authentication > Rate Limits** and raise the limit for sending emails to cover your busiest hour.
4. Open **Authentication > Sign In / Providers > Email** and check that the minimum password length is 6, with no required character types. Turn off leaked password protection if it is on. PrepMate accepts any password of 6 characters or more.

If this is missing, the Render log says `Email refused: custom SMTP is not set up in Supabase`.

## 2. Use the new email templates

In **Authentication > Emails > Templates**:

| Template | Subject | Body |
|---|---|---|
| Confirm signup | `Your PrepMate code: {{ .Token }}` | `docs/email-templates/confirm-signup.html` |
| Reset password | `Reset your PrepMate password` | `docs/email-templates/reset-password.html` |

The button opens a PrepMate page that waits for a tap. Mail systems that open links to scan them no longer use the link up. If your website address changes, update it in both files.

PrepMate accepts codes of 6 to 10 numbers. Set the length to 6 in the Email provider settings.

## 3. Turn on Google (optional)

1. In Google Cloud Console, set up the OAuth consent screen and publish it, so it is not limited to test users.
2. Create an OAuth client of type **Web application**.
   - Authorised JavaScript origin: `https://prepmate-ruddy.vercel.app`
   - Authorised redirect URI: copy the callback address from **Supabase > Authentication > Sign In / Providers > Google**. It ends in `/auth/v1/callback`.
3. Paste the client ID and client secret into that Supabase page and turn Google on.
4. In **Authentication > URL Configuration**, check that the Site URL is `https://prepmate-ruddy.vercel.app` and that the redirect list includes `https://prepmate-ruddy.vercel.app/login`.

The **Continue with Google** button appears by itself within about 10 minutes. It stays hidden while Google is off.

### Use it on your own computer

1. Set `FRONTEND_BASE_URL=http://localhost:5173` in `backend/.env` and restart the backend.
2. Add `http://localhost:5173/login` and `http://localhost:5173/reset-password` to the Supabase redirect list. Without them, Supabase sends you to the live website instead. Leave the Site URL alone.
3. Open PrepMate at `http://localhost:5173`, not `http://127.0.0.1:5173`. The browser treats them as two different websites, so Google sign-in cannot finish across them.

Google needs no localhost address, because it returns to Supabase first. Accounts made on your computer are real accounts when it uses the same Supabase project. The buttons in the PrepMate emails open the live website, so type the code to confirm an account on your computer.

## 4. Test it

1. Sign up with an address outside your Supabase team. Check that the email arrives, and that the code works.
2. Sign up with a second address and use the button instead of the code.
3. Open the same button again. It should say the link was already used.
4. Reset a password.
5. Sign in with Google, once as a new student and once with an email that already has a password.
6. Repeat step 1 with a college address, since those filters are the strictest.
