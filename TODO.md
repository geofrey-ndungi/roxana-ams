# To do

## Now
- [x] Commit and push Change password
- [x] Open the next pull request from feat/settings to feat/frontend
- [x] Limit wrong guesses on the sign in page
- [x] On the enroll board, move the 22 Grade 9 students to Leaving
- [ ] Try the enroll board on a real phone
- [x] Build Announcements

## Kiswahili
The words are in `frontend/src/i18n/en.json` and `sw.json`, with the same names in both.
- [x] Language button, sidebar, top bar, search, sign in page
- [x] Student pages, with their dates
- [x] Settings and Help, which students use too
- [x] Teacher pages
- [x] Admin pages
- [x] Use the same button names there as in the Help answers in `sw.json` (Hifadhi, Toa matokeo, Mtihani mpya, Andikisha wanafunzi and others)
- [x] Dates on the other pages, and the error messages from the server
- [ ] Let someone who speaks it well check every word in `sw.json`, and the server's messages in `server.sw.json`
- [ ] Let the school choose it: `CAN_CHOOSE` in `frontend/src/i18n/index.js`. Until then the button only works on a developer's computer

## When the app can send email
- [ ] Choose an email service, and an address for the school
- [ ] Decide what happens for students without an email: send the code to a guardian, or let the admin reset the password
- [ ] Each person confirms their email address once
- [ ] Changing the email address also needs the password
- [ ] Change password: email a 6-digit code first. It works once, for about 10 minutes
- [ ] Email people after their password was changed
- [ ] Build the "Forgot password?" page (until then the link on the sign in page opens the Help page, which says to ask the office)

## Before the school goes live
- [ ] Use HTTPS
- [ ] Turn off `DEBUG` in `config/settings.py` and fill in `ALLOWED_HOSTS`
- [ ] If the server runs several processes, set up a shared cache. The limits on wrong password guesses need it. Behind a proxy, also pass on the real address of each visitor, or everyone counts as one
- [ ] Delete the demo accounts, or change their passwords. The demo students share one that is written in the code
- [ ] Let the school check and approve the Privacy policy and the Terms of service, with someone who knows the Data Protection Act. They say "Draft" until then (`isDraft` in `features/help`)
- [ ] Let the school decide how long records are kept after someone leaves, and write it in the Privacy policy
- [ ] Put the school's own email address and phone number in `features/help/contact.js`
- [x] Protect the profile photos. They only open for people who are signed in
- [ ] Don't let the web server hand out the `media/` folder by itself, or anyone can open the photos again

## Later
- [x] Active sessions: show the real devices
- [x] Settings: save the preferences, academic transcript PDF
- [x] Write the text for Help center, Privacy policy and Terms of service
- [x] "Page not found" screen
- [x] Build the Help page
- [ ] New design for the enroll list
- [x] Academic years page
- [x] Add the 2027 terms on the Academic years page, before 2 January
- [x] Import a timetable from another term
- [x] Import the lessons into Term 1 2027 (Timetable, choose the term, Import)
- [x] Save who teaches each subject in each class (Subjects page). Add a lesson fills the teacher in
- [x] The page marked "Soon" for the admin: Attendance

---

# Notes from pull requests (all merged into feat/frontend)

The latest one added:
- The "not found" and "couldn't load" screens for teachers and classes
- Change password
- Limit on wrong guesses when signing in
- Active sessions. It needs `python manage.py migrate` after merging, and everyone signs in again once

## After merging
Run `python manage.py migrate`. It adds a table for students who are leaving.
(Already done on this computer. Any other computer or server still needs it.)

## Added
- **Enroll students board:** pick a class, then drag each student to their next class, to repeat, or to Leaving.
  - A whole class can be moved with one button, and several students can be moved together.
  - Nothing is stored until Save, which saves every move or none.
  - Students who already have attendance or marks for the year can change class, but can't be moved to Leaving or to no class, because that would delete those records.
  - The old list is still there under "List".
- **Leaving:** the system now records which students aren't coming back for a year.

## Security
- The API now asks for a login everywhere. Before, classes, subjects, terms, periods and academic years could be read without one.

## Fixed
- When enrolling from the list, students hidden by the class filter are now unticked. Before, they stayed ticked and would have been enrolled too.
- A student who doesn't exist now shows "Student not found" instead of a "Try again" button that could never work.

## Redesigned
- Short yes or no popups now share one style.
- "Student not found" and "Couldn't load this student" have new screens.

## Testing
- All 57 backend tests pass, including one that tries every API address without a login. The lint check and build are clean.
- The board was tested in the browser with a mouse, a keyboard and simulated touch, in light and dark mode. It hasn't been tried on a real phone yet.
