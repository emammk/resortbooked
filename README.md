# Friends Fund — shared contribution website

A responsive, static-style friend-group contribution tracker. Friends can view the list and total. One configured admin can sign in to add people, change names/photos/amounts, and remove people.

## What's included

- `index.html`, `styles.css`, `app.js` — the website.
- `firebase-config.js` — paste in your Firebase web app settings and admin UID.
- `firestore.rules` — public read access; admin-only changes to the member list.
- Profile photos are resized and stored directly in each Firestore member document, so this version does not require Firebase Storage or a billing upgrade.
- `vercel.json` — static hosting configuration.

## 1. Preview it on your computer

1. Extract the ZIP folder.
2. Open the folder in Visual Studio Code.
3. Install the **Live Server** extension if you do not already have it.
4. Right-click `index.html` and choose **Open with Live Server**.
5. The site opens with sample friends. Click **Admin access** → **Try admin editing** to test adding, editing, changing photos, and deleting.

This preview saves changes only in that browser using local storage. It is not shared with your friends. Do not use preview mode as your real security system.

## 2. Create and configure Firebase for shared updates

You need one Firebase project for the live shared website.

1. Open the [Firebase Console](https://console.firebase.google.com/) and create a project.
2. In **Project settings → General**, add a **Web app** and copy its Firebase configuration.
3. Open `firebase-config.js`. Replace the placeholder values in `firebaseConfig` with the values from your Web App.
4. In Firebase **Authentication → Sign-in method**, enable **Email/Password**.
5. In **Authentication → Users**, add your own admin user with an email and password. Open that user and copy its **UID**.
6. Paste that UID into `ADMIN_UID` in `firebase-config.js`.
7. Open `firestore.rules`, replace `PASTE_ADMIN_UID_HERE` with the same UID, and publish the rules in **Firestore Database → Rules**.
8. Create the Firestore database if it does not already exist. The website uses a collection named `members`; you do not need to add documents manually.
9. You do not need to enable Firebase Storage for this free-plan version. Profile photos are compressed and saved inside Firestore documents.

**Important:** The UID must match in `firebase-config.js` and `firestore.rules`. The website intentionally lets anyone who has the link read the names, amounts, and profile photos. Only your configured admin UID can change them. Do not put private or sensitive information in this public list.

## 3. Publish it on Vercel

1. Create a GitHub repository and upload all files in this folder.
2. Sign in to [Vercel](https://vercel.com/), choose **Add New → Project**, and import that GitHub repository.
3. Keep the Framework Preset as **Other**. No build command is needed; the project is a static website.
4. Deploy. Vercel will give you a website link to share with your friends.
5. Open the public link to view the list. Use **Admin access** on that same website and sign in with your Firebase admin email/password to edit it.

## 4. Using the website

- **Add a friend:** Admin access → Add a friend → enter name and amount → optionally choose a profile photo → Save friend.
- **Edit:** Use the pencil icon on that person's row.
- **Delete:** Use the trash icon and confirm.
- **Total:** The total and average are recalculated automatically whenever the list changes.
- **Friends:** They do not need accounts. They can view the page but will not see editing controls.

## Notes

- The app uses Firebase's browser SDK from Google's CDN, so visitors need an internet connection.
- The admin password is handled by Firebase Authentication; it is not stored in this website's files.
- Firebase config values are visible in the browser by design. The security boundary is the Firestore and Storage rules, not hiding the web config.
- If you change the admin account later, update the UID in `firebase-config.js`, `firestore.rules`, and `storage.rules` together.
