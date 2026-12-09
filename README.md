# Hyvinvointipysäkki website prototype

A self-contained, multilingual website prototype with a small Node.js backend. It has no third-party runtime dependencies. The interface is in Finnish, English, and Swedish; the default language is Finnish.

## Start it locally

1. Install Node.js 20 or newer if it is not already installed.
2. Open a terminal in this folder.
3. Run `node server.mjs`.
4. Open `http://127.0.0.1:3000` in a browser.

The app listens on the local computer only. It is not published to the internet.

## Publish a preview from your own GitHub

GitHub Pages is for static files and cannot run this app's Node.js booking and account backend. To publish the complete prototype, store this folder in a GitHub repository and connect that repository to Render as a Node web service.

1. Sign in to GitHub and create a repository. Keep it private while developing.
2. Upload the **contents** of this folder to the repository (including `render.yaml`), then commit the files.
3. Sign in to Render and choose **New → Blueprint**. Connect your GitHub repository and approve the deploy.
4. In the Render service's Environment settings, add `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD`. Use an email you control and a unique password with at least 16 characters. Keep the password secret. The hosted app does not create the local demo accounts.
5. After Render finishes deploying, use the `onrender.com` address shown on the service page as the preview link. New commits pushed to the connected branch can trigger a redeploy.

This is only suitable for a **temporary preview with fictional data**. The free service sleeps after 15 minutes without traffic, so its first response after sleeping can take about a minute. Its local filesystem is temporary, so bookings, user accounts, ONNI stops, and client-history notes may disappear after a restart or spin-down. Do not collect real bookings or client information. Render documents its free services as for testing and previewing, not production.

For a real public service, move data to an approved persistent database and use production-grade authentication, backups, audit logging, privacy controls, and security review first. GitHub stores source code; it does not provide the app's production database.

## Demo sign-ins

Use these accounts to explore the role-specific screens:

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@demo.local` | `AdminDemo!2026` |
| Internship student | `intern@demo.local` | `InternDemo!2026` |
| Client | `client@demo.local` | `ClientDemo!2026` |

New client accounts can also be created in the sign-in dialog. The admin screen can create internship-student accounts, update the displayed prices and service availability, publish ONNI stops, and add client-history notes. Staff/intern screens can make bookings on behalf of clients and see the appointment schedule. The client-history API is restricted to the admin role.

## Booking behavior in this prototype

- Clients sign in and book available weekday slots for the published service season.
- Staff and admins can book for someone else from the same booking form.
- A booking is recorded as a **pending request**; this app does not send email or confirm appointments automatically.
- Clients can cancel their own pending appointment online until 24 hours before the start time. Staff and admins can cancel appointments.
- The sample schedule uses five slots per weekday. Adjust the schedule and opening-day rules to match the real service before launch.
- Public pages show only open time choices and never list who has booked.
- The €5, 45-minute video conversation appears as a proposal and is disabled by default. It is not represented as an active service.
- There is no payment collection, video-call integration, automated email, SMS, password reset, or identity verification.

## Data and production limitations

This is a **local prototype**, not a production client-record system. Demo users, bookings, client-history notes, and ONNI stops are saved in `data/store.json` as ordinary JSON on the local computer. Although the application server restricts the client-history endpoint to admins, anyone with access to that file or computer can read the stored contents. Do not enter real client details, health information, or other sensitive information.

Before a real launch, replace the local JSON store with an institution-approved, managed database and identity service. Review privacy, retention, backups, audit logging, account recovery, access controls, secure hosting, HTTPS and secure cookies, rate limits, email delivery, payment handling, and all required organizational approvals. Have the role restrictions and data protection reviewed by the responsible Lapin AMK staff. The current prototype must not be used to diagnose, treat, or record clinical information.

The booking form currently records a request only; it does not charge a client. Payment and the proposed video-call purchase require a configured provider and approved service workflow. Keep the video service disabled until its delivery, privacy, and pricing arrangements are confirmed.

## Initial service information

The initial list is based on the Lapin AMK public service and price page checked on 9 December 2026. Confirm all details before using them publicly; prices can change. Services and displayed prices can be adjusted in the admin screen. Service descriptions and translations are maintained in `app.js` for this prototype.

Official references:

- [Hyvinvointipysäkki services, hours, prices, contact details](https://lapinamk.fi/palvelut/kehittamisymparistot/hyvinvointipysakki/)
- [ONNI wellbeing vehicle](https://lapinamk.fi/palvelut/kehittamisymparistot/onni-auto/)

## Files

- `index.html` — public website and dialogs
- `styles.css` — responsive visual design
- `app.js` — translations, booking interface, role dashboards, and memory game
- `server.mjs` — local web server, authentication, booking API, authorization, and persistence
- `data/store.json` — generated local prototype data; do not commit or publish it
