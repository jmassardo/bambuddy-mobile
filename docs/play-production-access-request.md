# Play Console — production access request

Google's standard "General test app" policy is scoped to apps that only serve a closed group of
testers. Bambuddy does not fit that policy: the Google Play listing is the only channel for the
general public to install it, and the store build is aimed at everyone. Until production access is
approved, this app cannot be released to the production track at all — the release pipeline can
only upload to internal testing (see `docs/release-operations.md`).

Submit this from **Play Console → Testing → Production → Overview → Request production access**.
The same text works for a Closed-testing request if the console asks for a closed-test submission
first. Replace the placeholders before pasting.

## App description (why this is not a test app)

> Bambuddy is the companion app for the Bambuddy smart pet feeder. It is a public-facing product
> app: anyone who owns a Bambuddy device installs it from Google Play to pair the feeder over
> Bluetooth, schedule and dispense meals, monitor food levels and battery status, view feeding
> history and error logs, and manage backups and firmware updates. It is also usable without a
> device, against the hosted demo instance, so prospective owners can evaluate it before buying.
>
> This is not a test or demo-only app. The Google Play listing is the primary and only distribution
> channel for our customers, and the app in this submission is the exact artefact we ship to the
> public. We are requesting production access so the released build can reach the production track.

## How to sign in and test

> **Option A — hosted demo instance (no account needed).** On first launch the app offers
> "Try the demo"; accept it and the app signs itself in against the hosted demo instance with
> built-in demo credentials, showing a populated account with a device and feeding history. If the
> demo instance is unreachable, the same screen offers a manual path instead of blocking.
>
> **Option B — your own server.** On the server screen choose "Use my own server" and enter the
> base URL of a Bambuddy server, then sign in:
>
> - Server URL: `<BAMBUDDY_DEMO_URL>`
> - Email: `<BAMBUDDY_DEMO_USERNAME>`
> - Password: `<BAMBUDDY_DEMO_PASSWORD>`
>
> Those credentials are the hosted demo account; the values live in the release pipeline's
> `release-ios` / `release-android` environment secrets (`BAMBUDDY_DEMO_URL`,
> `BAMBUDDY_DEMO_USERNAME`, `BAMBUDDY_DEMO_PASSWORD`).
>
> **Option C — no sign-in.** "Browse as a guest" reaches the setup flow without an account.
>
> Bluetooth pairing and dispensing require a physical Bambuddy feeder; every other screen is
> reachable without one.

## Testing history

> The app has been tested since <FIRST_INTERNAL_BUILD_DATE> through Google Play internal testing
> and TestFlight. Each release is built once on `develop`, uploaded for tester verification, and
> then promoted to production stores as the same artefact without a rebuild (see
> `docs/build-once-releases.md`). Internal testers have exercised pairing, feeding schedules,
> dispensing, history, backups and the update flow on both platforms.
>
> Current build under review: <VERSION> (build <BUILD_NUMBER>).

## Contact

> Name: <NAME>
> Email: <CONTACT_EMAIL>
> Website: <WEBSITE>

## After approval

1. Dispatch **Release promotion** on `main` with the tested `version` and `build_number`; the
   promote lane copies that exact artefact to the Android production track and submits the iOS
   build for review, then fast-forwards `main` to the verified candidate commit.
2. Dispatch **Release diagnose** with the same `version` and `build_number` to confirm the promote
   lane accepts the `internal`, `alpha`, `beta` and `production` tracks.
