# Daily Log Next: phone test list (Samsung S23)

Use this list after the APK build finishes. Tick each line. If something fails, write down the step number and what you saw (a screenshot helps).

**Before you start**

- Keep the old **Daily Log** app installed. The new app must not change it.
- In Supabase (Authentication > URL Configuration > Redirect URLs) the address `com.atharva.dailylog.next://auth` must be added, or Google sign-in will not come back to the new app.
- Both apps use the same cloud data. Do not change settings in both apps at the same time; the last one saved wins.

---

## 1. Install

1. [ ] On the phone, open GitHub > `daily-log-react` > Releases > **next-latest** and download `DailyLogNext.apk`.
2. [ ] Install it. Allow "install unknown apps" for your browser if Android asks.
3. [ ] The home screen now has **two** icons: "Daily Log" (old) and "Daily Log Next" (new).
4. [ ] Open the old **Daily Log** once: your data is still there and it works as before.

## 2. First open and sign in

5. [ ] Open **Daily Log Next**. The splash shows, then the sign-in page.
6. [ ] After about 3 seconds Android asks to allow **notifications**. Tap Allow. (It may also ask for location, for the weather.)
7. [ ] Tap **Continue with Google**. Chrome opens, pick your account.
8. [ ] You come back to **Daily Log Next** (not the old app, and no "open with" chooser).
9. [ ] Your data loads from the cloud (Home shows today's water and to-dos).

**Sign-in comes back and stays** (do these once; S = sign-in)

- S1. [ ] Settings > Sign out, then tap **Continue with Google** again. After you pick your account, the browser closes by itself and you are back in **Daily Log Next**, signed in. No "Open with" chooser, and you do not land on the website in the browser.
- S2. [ ] Swipe the app away from recent apps and open it again: it opens straight to Home, with no sign-in page.
- S3. [ ] Restart the phone and open the app: still signed in.
- S4. [ ] Turn on airplane mode, close the app fully, wait at least 1 hour (or leave it overnight), then open it: it opens offline, not on the sign-in page. Turn airplane mode off.
- S5. [ ] Sign out again. Tap **Continue with Google**, and while the account picker is showing, open 4 or 5 other big apps (camera, games) so Android may close Daily Log Next in the background. Then go back to the browser and pick your account: you still land in the app signed in (it may show "Opening your log" for a moment first).
- S6. [ ] Sign out, tap **Continue with Google**, then press back in the browser without picking an account: the app shows "Google sign-in was cancelled. Try again." Tap Try again and sign in normally.
- S7. [ ] If S1 opens the website in the browser instead of the app: in Supabase > Authentication > URL Configuration > Redirect URLs, check that `com.atharva.dailylog.next://auth` is there with no space or slash at the end, then try S1 again.

## 3. Home-screen widgets

Long-press the home screen > Widgets > find **Daily Log Next**. There are 7 widgets. Add each one.

10. [ ] **Water** (tank with +250 ml): shows today's water and goal, same numbers as the app.
11. [ ] **Timeline**: shows the water plan for today (needs the water plan on).
12. [ ] **Quick**: a row of water buttons.
13. [ ] **To-do**: up to 3 open to-dos for today.
14. [ ] **Snippets**: number of new snippets from friends.
15. [ ] **Next sip**: the next planned sip with a "Drank N ml" button (needs the dynamic water plan on).
16. [ ] **Signals**: Urine / Lips / Sweat buttons.
17. [ ] Make a widget bigger and smaller: it redraws and nothing is cut badly.
18. [ ] The old app's widgets are still listed under **Daily Log** and still work on their own.

**Tap to open the right screen** (close the app first each time):

19. [ ] Water widget > opens the app at the water tank (the tank pulses).
20. [ ] Timeline widget > opens the water plan.
21. [ ] To-do widget > opens To-dos.
22. [ ] Snippets widget > opens Snippets.
23. [ ] Next sip widget (not the button) > opens the water tank.

## 4. Add water from a widget

24. [ ] Close the app fully (swipe it away from recent apps).
25. [ ] Tap **+250** on the Water widget. The widget number goes up at once.
26. [ ] Tap a Quick button and the Next sip "Drank" button too.
27. [ ] Open **Daily Log Next**. A message says "Added N ml from your widget" (N = all taps together).
28. [ ] The entries are in today's list with the time you tapped, not the time you opened the app.
29. [ ] Open the old **Daily Log**: these taps did **not** go there.
30. [ ] Log water inside the app, go to the home screen: the widgets show the new total within a few seconds.

## 5. Reminders (alerts on this phone)

31. [ ] Settings > Reminders > turn on **Alerts on this phone**. If Android opens "Alarms & reminders", allow it and come back.
32. [ ] Tap **Send a test alert**. A notification "Alerts work on this phone." comes about 2 seconds later.
33. [ ] Add your own reminder 3 minutes from now. It rings on time, also with the screen off.
34. [ ] Tap that notification: the app opens on **Reminders**.
35. [ ] Turn the reminder off before it rings: it does not ring.
36. [ ] Water alerts (water plan off, older water reminders on): a "Time for water" alert comes; tapping it opens the water tank.
37. [ ] Turn **Alerts on this phone** off: no more alerts come.

**Water plan reminders** (dynamic water plan on: wake and sleep times set)

38. [ ] A plan reminder "Water: N ml" comes at the slot time. It has a **Snooze 15 min** button.
39. [ ] Tap Snooze: the same reminder comes back 15 minutes later.
40. [ ] Log the water in the app a few minutes before the next slot: that slot's reminder does **not** come.
41. [ ] Tap a plan reminder: the app opens at the water tank.

**After a restart**

42. [ ] Set a custom reminder 10 minutes ahead, then restart the phone (do not open the app).
43. [ ] The custom reminder still rings, and the next water plan reminder still rings.

44. [ ] Android Settings > Apps > Daily Log Next > Notifications shows "Water plan", "Water (quiet)" and "Water (firm)" (the last two appear after the first water alert).

## 6. Body signals widget

45. [ ] With the app closed, on the Signals widget tap **Urine**, then **Dark yellow**.
46. [ ] Open the app within a minute: the water plan's body signals show "Dark yellow" for urine, and the plan changes.
47. [ ] Answer a signal inside the app: the widget shows it after you leave the app.

## 7. Talk to AI voice

48. [ ] Open Talk to AI and tap the **mic**. Android asks for the microphone: Allow.
49. [ ] Speak a sentence: the words appear in the text box while you talk.
50. [ ] Type "I had " first, then use the mic: your words are added after the typed text.
51. [ ] Tap the mic again while it listens: it stops.

## 8. Screenshot block

52. [ ] Open a friend's snippet (the full-screen viewer). Try a screenshot: Android says it is not allowed (or the picture is black).
53. [ ] Close the snippet. Screenshots work again.
54. [ ] PIN lock screen: screenshots are **allowed** there, same as the old app (the old app only blocked the snippet viewer). Tell me if you want the lock screen blocked too.

## 9. Back button

55. [ ] With a sheet open (for example To-dos), press the Android back button (or swipe back). The app goes to the background, the same as the old app.
56. [ ] Open the app again from recent apps: it shows the same screen.

(The old app has no back-button handling. Tell me if you want back to close the top sheet first instead.)

## 10. Update banner

57. [ ] On this build no "App update ready" banner shows (the app is level 4, which is what the page needs).
58. [ ] If it ever shows: **Install** opens the `next-latest` download of **Daily Log Next** (not the old app). **Later** hides it for 20 hours.

## 11. Offline

59. [ ] Turn on airplane mode. Close the app fully, then open it.
60. [ ] The app opens (the website is inside the app) and shows the "You are offline" bar.
61. [ ] Add water and a note while offline. They show at once.
62. [ ] Turn airplane mode off with the app open. The bar says "Back online. Syncing now." and the entries reach the cloud (check on the website).

## 12. Small things

63. [ ] Buttons give a short vibration. Settings > Vibration off: no vibration.
64. [ ] Settings > **Invite a friend**: the Android share sheet opens.
65. [ ] Take a snippet photo: the camera opens.

---

**If a step fails:** note the step number, the time, and what you expected. For widgets and reminders, also note whether the app was open, in the background or fully closed.
