# Releasing

One page, in the order it is done. The numbers, the signing and the checks are in
[`.github/workflows/build-android.yml`](.github/workflows/build-android.yml); this
page points there instead of repeating them.

The app and the website are one product over one database: some files are the same in
both repositories, and the website's tests compare the two. So the app is pushed first.

If one release needs the database rules, or the notification server, up **before** the
website or the app, that is written for that release, and those steps move up.

## 1. The app's code

```bash
npm run version:bump
```

Only when the visible version should change (`1.2.22`). `patch` by default;
`npm run version:bump -- minor` or `major` for a bigger step. It writes `app.json` and an
entry in `CHANGELOG.md`; commit both. Android's build number is not its business: the
build stamps its own, one higher each time.

Push to `main`, and wait for the **Test** run of that commit to be green:

```bash
gh run list --branch main --limit 3
```

## 2. The APK

```bash
gh workflow run build-android.yml --ref main
```

Started by hand only. It takes about a quarter of an hour, and it stops by itself, and
says why, when the tests of that commit did not pass, when the push key is missing, when
the signature is not the one every build so far had, when the app's code is not inside,
or when the APK asks for a permission the app has no use for.

Download it from the run's page and look before handing it out:

- the file's name carries the commit and the number of the build;
- on a phone that has the app: it installs **over** it, with no need to remove it first;
- sign in, open a booking, send a chat message, and see that a notification arrives.

The same run makes the bundle (`.aab`) for Google Play.

**iPhone:** `build-ios.yml` runs on every push and proves that the app compiles; what it
makes is not signed and cannot be installed. A build for a phone is made on a Mac:
`bash scripts/ios-device-build.sh`, which says what to do next. Its number is 1000 + the
number of commits (`scripts/ios-plist.sh`).

## 3. The website

Push it, and from its own folder:

```bash
npm run deploy
```

It waits for the website's own tests on GitHub, builds, and uploads (its `DEPLOY.md`).

## 4. The rules and the notification server

The owner's, by hand. Only when they changed in this release:

- the database rules (`firestore.rules`, the same file in both repositories);
- the notification server, from the website's `worker` folder. Afterwards its address
  with `/version` at the end says which code is up (`worker/README.md` there).

## 5. Handing it out

- Give the APK out.
- Once people had time to install it, and only if older builds must not go on: the
  management's tools, "גרסה מינימלית של האפליקציה (אנדרואיד)". It is the number of the
  build + 1000, and every older app shows a screen that asks to update.

## Signing

Every APK is signed with one private key, kept out of this repository and given to the
build as repository secrets. An app signed with another key does not install over this
one, and nobody can make that key again: without it each person would have to remove the
app and install it anew, and Google Play would take no update.

`scripts/setup-signing-key.sh` makes a **new** key. Not a step of a release.
