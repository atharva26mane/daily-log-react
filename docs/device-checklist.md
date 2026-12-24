# Daily Log Next: phone test list (Samsung S23, Android 16 or 17)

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

44. [ ] Android Settings > Apps > Daily Log Next > Notifications shows "Water plan", "Water (quiet)", "Water (firm)" and "Reminders" (some appear only after the first alert of that kind).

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

## 13. Phone setup (Settings > Reminders > Phone setup)

Each line has a short reason under it. A tap opens Android's own screen for just that one. When you come back, the line says **On**.

66. [ ] **Notifications** says On (you allowed it in step 6). If it says Allow, tap it: Android asks, or opens this app's notification settings.
67. [ ] **Alarms and reminders**: On. If it says Allow, tap it, turn on the switch for Daily Log Next, press back.
68. [ ] **Run in the background**: tap Allow. Android asks "Let app always run in background?": tap Allow. Back in the app it says On.
69. [ ] Samsung only: Settings > Battery > Background usage limits. Daily Log Next is **not** in "Sleeping apps" or "Deep sleeping apps". (Add it to "Never sleeping apps" if you like.)
70. [ ] **Microphone**: tap Allow, Android asks, tap "While using the app". It says On. (The mic is only for talking to the AI.)
71. [ ] The note under the list says "All set for reminders."

## 14. Reminders with the app closed, on silent, and after a restart

72. [ ] Add a reminder 3 minutes ahead. Swipe the app away from recent apps. It rings on its minute.
73. [ ] Put the phone on **silent** (not vibrate). Phone setup > **Test the silent buzz**: the phone buzzes once, and a message explains it.
74. [ ] Still on silent: add a reminder 3 minutes ahead and close the app. The notification comes **and the phone buzzes**.
75. [ ] On **vibrate**: the same reminder buzzes once (not twice).
76. [ ] Add a reminder 10 minutes ahead, restart the phone, do not open the app. It still rings (and buzzes on silent).
77. [ ] Do Not Disturb on: write down whether the reminder shows and buzzes. Android decides this from your Do Not Disturb exceptions, so either answer is fine, I only need to know.

## 15. Bottle plan

78. [ ] Water tab > open a bottle (for example 750 ml, finish by 2 hours from now). Home's **Next up** now shows only the bottle's next step, like "Drink to mark 2 by 11:30", with one main button **Drank it**.
79. [ ] Tap **Drank it**: the step's water is logged, Home moves to the next mark. The day total goes up by the same amount.
80. [ ] The Water tab shows the same steps on the bottle card, and the plan card says "Your bottle plan is on". No other "next" is shown.
81. [ ] Wait past a step without drinking: the step turns into a catch-up. Each step is at most 250 ml, 15 to 20 minutes apart. If that does not fit, the card says "New finish h:mm pm" instead of asking for bigger gulps.
82. [ ] Close the app. The **Next sip** widget shows the same step ("Mark N by HH:MM" or "Catching up") and its button logs that step. Open the app: it is counted.
83. [ ] Log water with the **Quick** widget while the bottle is open: Next sip, Water and Timeline widgets all update within a few seconds.
84. [ ] Finish or stop the bottle: Home and the widget go back to the normal water plan.

## 16. Meal reminders

85. [ ] Settings > Reminders > Add: type "take vitamin D after lunch". The time field changes to Lunch / After / 20 min chips. Add it. The list says "20 min after lunch".
86. [ ] Talk to AI: "remind me to take my pill 30 min before dinner". The card says "Reminder · 30 min before dinner · every day", with the meal and gap chips. Change the gap on the card, then Add.
87. [ ] Also try "post breakfast" and "khane ke baad" (with the AI on).
88. [ ] Log lunch 30 minutes later than usual (food entry or the lunch check-in card). The lunch reminder moves: Settings > Reminders and Home Next up say "After lunch · moved to HH:MM", and the phone alert comes at the new time.
89. [ ] Log dinner early, 15 minutes before the "before dinner" reminder: it comes within about 2 minutes, saying "dinner was early".
90. [ ] Log dinner more than 30 minutes before its usual time: today's "before dinner" reminder is skipped and says so; tomorrow it is back at its usual time.
91. [ ] Usual meal times are in Settings (lunch 13:00 unless you changed it). Change lunch to 14:00: the "after lunch" reminder moves to 14:20 on days you do not log lunch.

## 17. Widgets without opening the app

92. [ ] With the app closed for a few hours, every widget (Water, Quick, Next sip, Signals, Timeline, To-do) still shows today's day, not yesterday's.
93. [ ] A tap on any water widget updates all the water widgets at once (Water, Quick, Next sip, Timeline).
94. [ ] After a phone restart, the widgets show the right numbers before you open the app.

## 18. Safe bottle catch-up

95. [ ] Open a 1 litre bottle with a finish time 30 minutes from now, drink nothing for 20 minutes. Home, the Water tab and the Next sip widget all show the same next step, never more than 250 ml, and the line says "New finish h:mm pm".
96. [ ] While the bottle is open, the Water tab timeline shows only bottle steps (no separate sips).
97. [ ] Set bedtime to about 2 hours 30 minutes from now and open a big bottle. No step is placed in the last 2 hours before bed, and the card says kindly how much can stay in the bottle.

## 19. Urine widget

98. [ ] Long-press the home screen > Widgets > Daily Log Next > **Urine**. Add it. It shows four colour tiles: Very light, Light, Yellow, Dark. (Android widgets cannot hold a real slider, so it is one tap on a colour.)
99. [ ] With the app closed, tap **Dark**. A short message shows, the Dark tile gets an outline and the widget says "Logged: dark urine at h:mm pm". The app does not open.
100. [ ] The Next sip widget moves its next sip sooner and says "Moved sooner: darker urine at h:mm pm".
101. [ ] Open the app: the visit is in today's History with its colour, and on your other devices after sync.
102. [ ] Tap **Very light** three times within 2 hours: the next sip is spaced out a little, with "Spaced out: very light urine, 3 visits in 2 hours".
103. [ ] Switch the phone to dark mode: the tiles and words are still easy to read.
104. [ ] In the app: Add > **Track signal**. The urine slider at the top logs a visit when you let go, and the Water tab shows the same reason line.

## 20. Bottle step notifications

105. [ ] Open a bottle and close the app. At each step a notification says "Drink to mark N (250 ml)" with **Drank it** and **Snooze 10 min**.
106. [ ] Tap **Drank it** on the notification: the water is logged without opening the app, and the widgets update.
107. [ ] Tap **Snooze 10 min**: it comes back 10 minutes later.
108. [ ] Restart the phone during an open bottle: the next step still comes on time.
109. [ ] Log a dark urine visit from the widget: the next step notification comes sooner.

## 21. Call-like alerts

110. [ ] After updating, the app asks once to allow **full screen alerts**, with the reason. Tap **Open settings** and turn it on. If it did not ask, or you tapped Not now: Settings > Apps > Daily Log Next > Notifications > **Full screen notifications** (on some versions: Settings > Apps > Special access > **Full screen intents** > Daily Log Next) and turn it on.
111. [ ] Settings > **Alerts**: four rows (Water sips, Bottle steps, Reminders, To-dos), each Call-like or Normal. All start as Call-like. "Vibrate for" offers 30 s, 1 min, 2 min and Until tapped; 2 min is chosen.
112. [ ] Your existing reminders are Call-like after the update (Settings > Reminders > edit one: Alert shows Call-like). Change one to Normal; it stays Normal after reopening the app.
113. [ ] Tap **Try a call-like alert** and lock the phone. It fills the screen over the lock screen, with big **Done** and **Snooze** buttons. It vibrates, with no sound.
114. [ ] Leave it: the vibration stops after 2 minutes (or the length you picked). Tap anywhere: it stops at once.
115. [ ] Pick **Until tapped**: it keeps vibrating until you tap it.
116. [ ] Turn on **Do not disturb**: the alert is silent and shows as a normal notification, no full screen.
117. [ ] Put the ringer on **silent** (not Do not disturb): the alert still vibrates.
118. [ ] Set Water sips to **Normal**: water reminders come as normal notifications, not full screen.
119. [ ] With the app closed and after a restart, a call-like reminder still comes full screen at its time.


## 22. Snooze, volume buttons and Quiet for today (Samsung S23)

120. [ ] Close the app fully (swipe it away). When a **water sip** alert comes, tap **Snooze 10 min** on the notification: the vibration stops and the alert closes. It comes back 10 minutes later.
121. [ ] Do the same for a **bottle step**, a **reminder** and a **to-do**: each one closes on Snooze and comes back 10 minutes later. On the bottle step that comes back, **Drank it** logs the water (check the Water tab), and the plan is not moved.
122. [ ] Lock the phone. When a call-like alert fills the screen, tap **Snooze 10 min** on it: it closes, the vibration stops, and 10 minutes later it comes back full screen again.
123. [ ] Snooze an alert, then restart the phone right away. About 10 minutes after the Snooze it still comes back (call-like ones full screen).
124. [ ] While a call-like alert is vibrating on the lock screen, press **volume down**: the vibration stops, the alert stays on screen with its buttons. Do it again with **volume up** on the next one.
125. [ ] With the app open, wait for a call-like alert and press a volume button: the vibration stops and the alert stays.
126. [ ] Settings > **Alerts** > **Quiet for today**: turn it on. It says "Quiet until 4:00 AM", with **All** picked, and a **Turn off now** row. The Alerts row in Settings also says "Quiet until 4:00 AM".
127. [ ] While it is on, a call-like alert comes as a silent normal notification: no vibration, no full screen. Its **Drank it** / **Done** and **Snooze 10 min** buttons still work.
128. [ ] Pick only **Water sips**: water sips are silent, but a call-like reminder still comes full screen with vibration.
129. [ ] Tap **Turn off now**: the next call-like alert is full screen and vibrates again.
130. [ ] Leave it on overnight: after 4:00 AM it is off by itself, and alerts are call-like again.

## 23. Reminder reliability (Samsung S23, Android 16 / 17)

131. [ ] **Reboot:** set a reminder for 10 minutes from now, restart the phone and do not open the app. It rings on time. A daily reminder also rings the next day without opening the app.
132. [ ] **App update:** install a newer Daily Log Next APK over this one and do not open it. The next reminder still rings.
133. [ ] **Clock change:** Settings > General management > Date and time: turn off automatic time and move the clock 1 hour ahead. A daily 9:00 PM reminder still rings at 9:00 PM by the new clock, not an hour off. Turn automatic time back on.
134. [ ] **Time zone change:** switch the time zone to London and back. Daily reminders keep their local time (9:00 PM stays 9:00 PM).
135. [ ] **Battery restriction:** Settings > Apps > Daily Log Next > Battery > Restricted. Open the app: Home shows "Some reminders may not ring". Settings > Alerts > Health check shows **Battery and sleeping apps** in red with the Samsung steps. **Fix** opens the phone's battery screen. Set Unrestricted, come back: the line is green and the Home card is gone.
136. [ ] **Sleeping apps:** Settings > Battery > Background usage limits: add Daily Log Next to **Deep sleeping apps**. Open the app: the health check shows Battery in red. Take it off and add it to **Never sleeping apps**: green again.
137. [ ] **A notification type turned off:** long-press a reminder notification > turn off **Reminders**. Open the app: Home warns, and the health check shows Reminders in red. **Fix** opens that notification type; turn it on: green.
138. [ ] **Duplicates:** with the old Daily Log (or Parn) also installed, open Daily Log Next: Home shows "Alerts are on in more than one app". Tap **This app sends my alerts**: the card goes. Settings > Alerts > Health check shows the choice. Tap **Keep this one silent** there: this app sends no reminders and water alerts after that (check for an hour). Tap **This app sends my alerts** again: they come back.
139. [ ] **Edit and delete:** snooze a reminder, then change its time in Reminders. The snoozed one never comes back; the new time rings. Snooze another, then delete it: it never comes back.
140. [ ] **Meal reminder once:** an "after lunch" reminder rings. Then log lunch again later: it does not ring a second time that day.
141. [ ] **Snooze merge:** snooze a water sip so it would come back within 5 minutes of the next sip: only one water alert comes.
142. [ ] **Time passed:** in the AI chat at 10 PM say "remind me at 9 am today": the card says "Today has passed: set for tomorrow?". Tap **Set for tomorrow**, add it: it rings tomorrow at 9:00 AM, nothing rings now.
143. [ ] **"8 dinner":** say "remind me 8 dinner": the card shows **8:00 pm**.
144. [ ] **After midnight:** a reminder at 1:00 AM on a Monday-only reminder rings on the night after Monday (Tuesday 1:00 AM), not on the night after Sunday.
145. [ ] **Sync:** change a reminder's time on the website. Open the app on the phone: the alarm moves to the new time (check that the old time stays quiet).
146. [ ] **Health check counts:** Settings > Alerts > Health check shows "Alerts set on the phone" with the count and the next time. With alerts on and nothing set for the next 24 hours, it says so in red.

## 24. New features (Samsung S23, Android 16 / 17)

147. [ ] **Today widget:** long-press the home screen > Widgets > Daily Log Next > **Today**. It shows three rings: water, to-dos done and sleep. Log 250 ml in the app: the water ring grows within a few seconds. Tick a to-do: the middle ring moves. Tap the widget: the app opens on today's Home.
148. [ ] **Today widget, new day:** after 4:00 AM, without opening the app, the water ring is empty and sleep shows "-". Log sleep in the app: the sleep ring fills (full at 8 hours).
149. [ ] **Today widget, dark mode:** switch the phone to dark mode: the widget turns dark and the text stays readable.
150. [ ] **Medicine alert:** add a medicine for 2 minutes from now (+ > Medicines). It rings as a reminder with the dose. Tap it: the app opens on Medicines. Tick the dose on Home: the stock goes down by one.
151. [ ] **Medicine ticked early:** add a medicine for 5 minutes from now and tick it on Home right away: it does not ring.
152. [ ] **Running low:** set "How many you have" to 6 and "Running low at" to 5, tick a dose: a note says it is running low, Home shows "Running low", and the next alert text says how many are left.
153. [ ] **Medicine days:** a medicine set only for Monday does not ring on other days, also with the app closed.
154. [ ] **Habits and freeze:** add a habit, tick it 2 days, skip a day, tick the next: the streak keeps going with a small snowflake. Skip 2 days in the same week: the streak starts again.
155. [ ] **Caffeine:** after 4:00 PM tap **Coffee** in the + sheet: a gentle note about sleep shows. Settings > Tracking > Caffeine cutoff: change it to 6:00 PM, tap again: no note.
156. [ ] **Favourite meals:** add a food entry, tap **Add to favourite meals**. Open +: it shows under Favourite meals. Tap it: the meal is logged now.
157. [ ] **Weekly review:** on Sunday after 6:00 PM Home shows **Your week** with three lines. With AI off it says "Written from your numbers."
158. [ ] **Sync:** add a habit on the website. Open the app on the phone: it shows, with its ticks.
159. [ ] **Weekly backup:** open the app with some logs. About 10 seconds later, open the Files app > Downloads > Daily Log Next: a file "daily-log-weekly-<today>.json" is there. Settings > Backup lists it under "Weekly backups on this phone".
160. [ ] **Back up now and keep 4:** in Settings > Backup tap **Back up now** on 5 different days (or change the phone's date): only the newest 4 files stay in Downloads > Daily Log Next.
161. [ ] **Restore:** delete one day's entry, then in Settings > Backup tap **Restore** on the newest backup and OK: the entry comes back, and the other days are unchanged.
162. [ ] **Kept after removing the app:** uninstall Daily Log Next: the files stay in Downloads > Daily Log Next. After installing again, **Import backup file** can pick one of them.

## 25. Live updates everywhere (Samsung S23, Android 16 / 17)

163. [ ] **Widget button with the app closed:** close the app fully (swipe it away from Recents). Tap **Drank it** (or +250) on the water widget. The widget number goes up within a few seconds. Open the app: Home's ring, Next up, the Water tab number, the bottle card and History today all show the new water at once, with no pull-down or tab switch.
164. [ ] **Notification Drank it, app closed:** let a water reminder ring with the app closed and tap **Drank it** on it. The widget goes up within a few seconds. Open the app: Home and Water show the new water at once.
165. [ ] **Notification Drank it, app open:** keep the app open on Home, pull down the notification shade and tap **Drank it** on a water reminder. Within about 5 seconds Home's ring and Next up change, without touching the app.
166. [ ] **Logging in the app updates the widget:** with the widget on the home screen, log 250 ml in the app, then go to the home screen: the widget already shows the new number (within about a second).
167. [ ] **Bottle plan and Home together:** with the bottle plan on, tap **Drank it** on Home, then open the Water tab: the bottle card and the plan already moved. Tap the bottle step on the Water tab, go back to Home: Next up already shows the next step.
168. [ ] **To-do ticked in the app:** with the Today widget on the home screen, tick a to-do on Home, then go to the home screen: the widget's middle ring already moved. Its reminder does not ring later.
169. [ ] **Website and phone:** with the app open on the phone, add water on the website. Within a few seconds of the sync (or when you come back to the app) Home, Water and the widget show it.
170. [ ] **4 AM with the app open:** leave the app open on Home over 4:00 AM (or change the phone's time across 4:00 AM). Within half a minute Home, Water, History today and the widget show the new day.

## 26. Reject on call-like alerts (Samsung S23, Android 16 / 17)

171. [ ] Settings > Alerts > **Try a call-like alert**, lock the phone. The page shows **Done**, **Snooze 10 min** and, further down, a red **Reject**. Tap Reject: the vibration stops at once, the page and the notification go.
172. [ ] When a **water sip** comes, tap **Reject**: the Water tab and the widgets show the same total as before. The sip does not come back. The next planned sip comes at its time.
173. [ ] Open the app right after a Reject: no new water alert in the next 20 minutes, unless one was already planned.
174. [ ] Swipe the app away. When an alert comes, tap **Reject** on the notification (open it with the small arrow if the buttons are hidden): it closes, nothing is logged.
175. [ ] Set two reminders for the same minute and lock the phone. Reject the one on screen: the other one comes on screen. Tap Reject twice quickly: only one goes.
176. [ ] Press **Back** on an alert: the vibration stops, and the alert waits in the notifications with its three buttons.
177. [ ] Leave an alert until the vibration ends, then tap **Reject**: it closes. The screen may go dark after the vibration ends.
178. [ ] Reject a daily reminder: it rings again tomorrow. Reject one, then restart the phone: it does not come back.
179. [ ] Settings > Display > Font size at the largest, dark mode on: all three buttons are readable and on screen. Turn the phone on its side: text left, buttons right.

## 27. Alerts follow their source

180. [ ] On Thursday set a reminder only for Monday, and do not open the app until then: it rings on Monday.
181. [ ] Add a to-do with a time 3 days ahead and do not open the app: it rings.
182. [ ] Open the app about 30 seconds before a reminder is due: it still rings.
183. [ ] Let a to-do alert come, then tick the to-do in the app: its notification goes within a few seconds.
184. [ ] Snooze an alert, then turn **Alerts on this phone** off: it does not come back.
185. [ ] App closed: reach the water goal with the widget. No more water sips today; reminders still come.

---

**If a step fails:** note the step number, the time, and what you expected. For widgets and reminders, also note whether the app was open, in the background or fully closed.
