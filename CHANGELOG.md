# Changelog

What changed and why, newest first, for the owner to review.

## v7.23.2 (Jan 1 2027): Android app 2.8.0 for everyone

- The normal download is now version 2.8.0, with priority, sounds, vibration, quiet hours and hidden lock screen amounts for notifications. Apps already installed offer the update when they open.

## v7.23.1 (Jan 1 2027): Android app 2.7.1 for everyone

- The normal download is now version 2.7.1, tried on a real phone. It adds Payments from your phone and opening text shared from other apps as an entry. Apps already installed offer the update when they open.
- Version 2.8.0, with sounds and priority for notifications, stays the test download for now.

## v7.23.0 (Jan 1 2027): Notifications your way (test app 2.8.0)

- Priority for everything or for one kind alone: Quiet (no sound), Normal, or Important (pops up on screen). Works in browsers too.
- Sound, in the Android app: five made for Paisafolio (Coin, Bell, Chime, Drop, Peak), any sound on the phone, or your own audio file. Each kind can have its own, with its own vibration. Tap to hear it; Try it shows a real one.
- Quiet hours: notifications still come, without a sound. Pause: an hour, until morning or a week.
- Hide amounts on the lock screen.
- Times: when the morning and evening ones come, how many days before a due date to warn, and how big a move must be. The same on all devices.
- New: a habit reminder each evening for the ones not ticked yet, for people who have ticked one in the last 7 days.
- Bills, debts, habits and the evening reminder have a "Remind me in 1 hour" button in the Android app.
- The app is version 2.8.0, still offered as the separate test download. The normal download stays 2.6.0.

## v7.22.0 (Jan 1 2027): Payments from your phone, better (test app 2.7.1)

- The list shows every app that opens from the launcher, with its icon, in three groups: Reading, Likely to show payments (Tick all), and All other apps. It scrolls with the sheet, and search stays at the top.
- Send a test payment checks the whole way round with a real notification. No money moves and nothing is added.
- A switch pauses reading without taking the permission away.
- Each app can have its own account, so an eSewa payment always comes out of the eSewa wallet.
- Each app shows how many payments it brought and when the last one came.
- A payment that arrives while Paisafolio is open appears at once. One that arrived while the phone had closed Paisafolio is picked up later, if its notification is still there, and never twice.
- "If payments stop arriving" opens the phone's Autostart and battery settings.
- On phones with their own permission for seeing other apps (Xiaomi and some others), the app asks for it once, so the list is not cut short.

## v7.21.0 (Jan 1 2027): See when a habit began

- A small flag marks the day each habit began. Days before it are faint dots, and its row says "From 12 Nov".
- A habit begins the day it was added, or at its first tick if that is earlier.
- Going back stops at the month the first habit began, so there are no empty months to scroll through.
- The habit calendar says "Started 12 Nov"; tapping it goes to that day. The habit's own sheet says it too.
- Percentages, goals and pace count only the days since a habit began, so a new habit no longer pulls the month down.

## v7.20.1 (Jan 1 2027): Review after the new parts

- Vibration strength in Settings stays on screen on a small phone with the largest text and spacing.
- Checked again: every button on all 7 pages, sync between two devices, shared debts between two accounts, server errors, and the database's security checks.
- Removed from Supabase the two temporary accounts used to test live updates and shared debts. They held only test data.

## v7.20.0 (Jan 1 2027): Payments from your phone (test app 2.7.0)

- With the new Android app, payment messages from eSewa, Khalti, your bank or SMS wait at the top of Spending. Add takes one tap; tapping the row opens it to change first. Home shows how many are waiting.
- It is off until turned on in Settings, Payments from your phone: tick the apps, then allow it in Android. Other apps are ignored, only messages that look like a payment are kept, and they stay on the phone.
- The bank and the wallet telling of the same payment count once, and one already typed by hand is left out.
- Text shared from any app opens in Paisafolio as an entry.
- The app is version 2.7.0, offered as a separate test download (Paisafolio-test.apk) until it has been tried on a real phone. The normal download stays 2.6.0.
- The privacy page says how payment messages are handled.

## v7.19.0 (Jan 1 2027): Less typing

- Add expense has three shortcuts: Photo (Folio reads a receipt and offers the entry), Message (paste one or many payment messages) and Statement (an eSewa, Khalti or bank file, CSV or Excel).
- A statement opens as a list to check. What is already here is left out, moves between your own accounts are off, a category changed once goes to the same shop everywhere, and Undo takes it all back. Messages and statements are read on your device.
- Share a payment text from another app to Paisafolio (installed from the browser) and it opens filled in.
- Shops are remembered: the same note goes to the category you used before, and typing the first letters offers it with its category and account.
- Evening reminder at 8 when nothing was added that day. It has its own switch in Notifications.
- Undo also removes what an action added.

## v7.18.2 (Jan 1 2027): US shares, finishing touches

- Searching google, facebook or youtube finds Alphabet and Meta. Weekly candles are weekly again, ten years back.

## v7.18.1 (Jan 1 2027): US prices answer on the live site

- The first price source for US shares refused our server, so search found nothing. Names now come from Nasdaq's public list and prices from Yahoo Finance, both checked from the live site. Four-hour candles work too.

## v7.18.0 (Jan 1 2027): US stocks and Binance stocks

- Add asset, Stocks: search any US share or fund by name or symbol, next to NEPSE. Live price, day change, price line, candles and net worth history all follow it. Names come from Nasdaq's public list, prices from Yahoo Finance.
- A US share typed by hand before: open it, Edit, and pick it from the list to give it a live price.
- Add asset, Crypto: the 131 stocks Binance sells (NVDAB, TSLAB, CRCLB and the rest) are built in, so they are always found, by name or symbol, and priced straight from Binance. Before, they were missing whenever CoinGecko was busy.
- The crypto search shows up to 12 results, not 7.

## v7.17.0 (Jan 1 2027): Export, import and restore, item by item

- Open Assets, Entries, Spending, Debts, Goals, Bills or Settings and tick single things, with a search. Each habit is a line of its own.
- Pick dates for entries and spending: this month, this year or your own.
- Leaving a holding out leaves its entries out too.
- Restore can bring back one deleted thing and leave the rest alone, or put everything exactly as it was. It says how many newer things would go.
- A file saved in another main currency is converted on import; before, its amounts were read as yours.
- Importing over a holding you already have counts its entries together and keeps one opening balance.

## v7.16.0 (Jan 1 2027): Debts you keep together

- Add a debt and pick someone from your circle. They see "says they lent you Rs.1,000" and choose Accept or Not right. An existing debt can be shared too, from Edit, with its whole history.
- Either of you can record a payment or more money. The balance changes on both sides only after the other one confirms. A due date or interest change is asked the same way.
- You both see the same history. Which account the money went through stays private, and it only moves once they say yes.
- Open someone in Circle to see the total between you, and settle everything at once.
- Notifications for circle requests, shared debts, payments and answers, with their own switch in Settings > Notifications.
- Stop sharing at any time: both keep their own private copy. Other debts stay private as before.
- Database: tables `shared_debts` and `shared_debt_entries`, readable only by the two people and changed only through checked functions (migration `shared_debts`).

## v7.15.0 (Jan 1 2027): Live updates

- What you add or change shows on your other devices by itself, in about two seconds. Nothing moves under an open form; it waits until you close it.
- Circle is live: requests, answers and what people share show at once, with a short message.
- A new look or announcement from the admin reaches everyone who has the app open.
- Admins can switch live updates off in Site look > More.
- Someone who asks to join your circle is shown by name even if they have no username.
- Database: signals sent through Supabase Realtime. They carry no data, only "look again", and each person can hear only their own. Migrations `live_updates` and `circle_names_without_username` applied.

## v7.14.1 (Jan 1 2027): All NEPSE shares, all day

- While the market is open the list held only shares already traded that day. Two sources are now joined, so all of them are there.
- The password row updates at once while the account sheet is open.

## v7.14.0 (Jan 1 2027): Bars that explain themselves, clearer habits

- Tap, hold or point at any coloured bar (spending, budget, money in and out, month by month, Home, habits) and it says what that piece is, how much and its share.
- Habits ask "How often": every day, days a week or days a month, and say in words what counts as a full score.
- Password: an account made with Google that later added a password now says "Change it". It kept saying "Add one". Supabase: new function `has_password()`, which tells only the signed-in person, yes or no.
- NEPSE shares are found by company name too, not only by symbol.
- A day with nothing on it says so, instead of "Nothing here for what you picked".

## v7.13.2 (Dec 23 2026): Smooth theme circle, tidy chat options

- The light and dark circle opens at a steady speed to the end. It used to crawl over the last corner, while saving ran at the same moment.
- Tapping the theme button twice quickly no longer crashes the page.
- Folio chats: hold a chat, or tap its dots, for a small menu with Rename, Pin, Copy and Delete.

## v7.13.1 (Dec 23 2026): Header stays put when the theme changes

- Switching between light and dark on a scrolled page no longer makes the header jump up on Android. It is now pinned to the screen like the bottom bar.
- On phones, Plan and Reports change theme at once, without the circle, because their own pinned rows could jump the same way.

## v7.13.0 (Dec 23 2026): Spending in clear sections

- Money in and out, "Where it went" and "Month by month" each sit in their own box, like bills and activity already did, so it is easy to see where one part ends.

## v7.12.3 (Dec 23 2026): whole tabs, whole notes

- The tabs above Daily profit and loss could be nudged up by a finger, which sliced off their tops. They now only move sideways.
- Spending: long notes are shown in full for the day you tap, and on two lines in Activity. They used to be cut after one line.
- Spending: a small "Tap a day to see what it went on" under the chart, until you have done it once.
- The same tab fix on Assets, Debts and All entries. Their tap area is also 4px bigger above and below, and nothing else moved.

## v7.12.2 (Dec 23 2026): a header that stays put

- Opening Account or any other sheet no longer pushes the header up under the status bar. The same goes for confirm boxes and the app tour.
- On phones, tall sheets now stop just below the header, so it is never cut in half.
- The tick in the small green dot on your profile photo is centred, and so are its other icons (syncing, waiting, offline, failed).
- On phones the header is fully solid once you scroll, so page text no longer shows faintly through it.

## v7.12.1 (Dec 23 2026): quicker Folio backup, chart lines in your colour

- Folio: with more than one AI key, one that stays silent for 12 seconds is skipped and the next key answers. It could take 36 seconds before.
- Look studio: an accent colour now also reaches the chart and mountain lines in light mode, which stayed orange.

## v7.12.0 (Dec 23 2026): see what a day and a past month went on

- Spending: tap a bar and that day's entries appear right under the chart, each with its category, account and amount. They used to be only in Activity, far down the page.
- Spending: new "Month by month" list. Each month shows its total, a bar split by category and the biggest categories. Tap a month to open it.
- Choose a category under "Where it went" and the same list shows that category in every month. Your own categories work too.
- Admins can hide "Month by month" in the look studio, under Pages.
- Folio: answers about "this month", habits and net worth history no longer change with the month or chart range open on screen. Debts due today are not called overdue, and recurring items due today count as due.
- Coin charts no longer ask the price service for a history it always refuses, so they load with one request fewer.
- Removed unused functions, variables and styles.

## v7.11.1 (Dec 23 2026): easier GitHub token

- The link on the versions page opens GitHub's token form with the name, one-year expiry and permission already filled in.
- Going back was checked against the real GitHub repository, up to the last step: it built 7.8.0 correctly. The live site was not switched.

## v7.11.0 (Dec 23 2026): go back to an earlier version

- New: Settings > Update history > Go back to an earlier version. Pick any version since 6.7.1 and the whole site returns to it in about a minute, for everyone. "Back to the newest" undoes it.
- It needs one thing from you, once: a GitHub token for this repository. The page shows the four steps. The token is locked on the server and never shown again.
- Going back changes files only. Records stay as they are, nothing is removed from the history, and the update history, the Android app and this page always stay the newest.
- On an earlier version, admins see a small "Change version" button, so there is always a way forward again.
- Versions from before the present database are left out, since they would open the old one.
- Looks (colours, sizes, words) have their own history in the look studio, under More.
- Checked against a copy of the repository: to 6.20.2, to 7.8.0 and back to the newest, which came out identical.
- Database: new table site_secrets, readable only by the server.

## v7.10.0 (Dec 23 2026): Folio for everyone, with a face

- New: Settings > Admin > Folio. Add your own AI keys there and everyone can use Folio without a key of their own. As many keys and providers as you like.
- They are tried from the top. When one is refused, out of credit, over its limit or not answering, the next one takes over, even halfway through an answer. The one that failed rests and is tried again later. You see how each is doing, can test it, reorder it or turn it off.
- The keys are locked on the server and never shown again, to anyone. Only the last four characters come back.
- You set how many questions a day each signed-in person, each visitor and everyone together can ask (40, 10 and 1,500 to start), and whether people may add their own keys.
- Answers now appear live, as the AI writes them. You choose live, typed out or all at once, the typing speed, short or long answers, and extra instructions for Folio. "Answer speed" is gone from everyone's Settings.
- A stop button while Folio answers. Entries and charts say "Filling it in" while they are made.
- People with several keys of their own: when one fails, their others stand in.
- Folio has a face. It blinks, looks where you touch, rolls while it thinks, hops when it is done and peeks from the edge of the screen. A green dot means an answer came while the chat was closed.
- The privacy policy and terms say how the built-in AI works.
- Database: new tables ai_keys, ai_settings and ai_usage, and three functions, readable only by the server.
- Not yet checked with a real provider: the tests used pretend ones, since no key has been added yet.

## v7.9.0 (Dec 23 2026): Android app 2.6.0

- The app now fills the whole screen: the sky on Home, the lock screen and sign-in runs behind the status bar, with no plain strip above the heading.
- The opening screen uses the new colours and Anek, or the font you chose.
- The Android app will offer this update by itself, or use Settings > Check for updates.
- Tapping a tab answers faster: 4 ms instead of 22 on a slowed-down phone test.
- Home's "At a glance" no longer repeats a debt that is already under "Needs you".
- A new picture when the site is shared as a link.

## v7.8.1 (Dec 23 2026): legal pages, lighter fonts

- The privacy policy and terms have the app's new look, and now also cover notifications, saved Folio chats, key backup and the sources of Nepali share prices.
- Choosing Inter, IBM Plex, Space Grotesk or JetBrains Mono downloads one font file instead of three, about a third of the data. 28 duplicate files are gone.
- A new README. The separate setup-ai-sync.sql is gone, since schema.sql already has all of it.

## v7.8.0 (Dec 23 2026): cloud sync rebuilt

- Two devices can now change things at the same time, even offline. Each keeps its own additions, edits and deletions, and money added on both to the same account is counted from both.
- Fixed: accounts with more than 1,000 expenses or entries only received the first 1,000 on a new device.
- Fixed: something deleted offline could come back, and so could deleted habits.
- Fixed: a change made while a sync was running could be lost.
- Fixed: settings changed on one device could be overwritten by another's older ones.
- Fixed: a restored backup was shown but not saved, so closing the app lost it.
- Fixed: "Delete everything" while offline now also clears the account once you are back online.
- If the account does not answer properly, nothing is deleted on this device.
- Checked with a simulated account and two devices: offline edits, lost replies, 2,350 expenses, an expired session, switching accounts and older copies.

## v7.7.0 (Dec 23 2026): export, backups, sync and sharing

- Sharing a holding or a debt makes a picture in the app's own look: the mountain, your font, dark or light. A holding can also be saved as a spreadsheet or copied as text, from the same sheet.
- Fixed: in any currency but the base one, those pictures and the text table converted amounts twice. A buy of $4,000 showed as $28.
- Export, import, backups and sync are redone: one tap instead of three, no fake progress bars, plain words.
- Import shows what is in the file before anything changes, and says how many were added, updated or unreadable.
- The last of the old styles is gone. Every page and sheet was compared before and after: nothing else changed.
- About 900 lines of code less.

## v7.6.0 (Dec 23 2026): new Folio and one search

- Folio has a clean full-height chat: answers read as plain text, entries and charts are tidy cards, and ideas to start with are a simple list.
- Long answers no longer redraw the whole chat for every word, so they unroll smoothly and leave you where you scrolled.
- Search and the hidden command box are now one. It finds holdings, people, spending, goals, bills and entries, and runs things too: type "budget", "export" or "add expense".
- On a computer: Ctrl+K or Ctrl+F opens it, arrows move, Enter opens.
- Folio understands the unit of a new metal: "2 tola silver" opens as tola.
- Chats, AI models and the key form are redone in the same style.

## v7.5.0 (Dec 23 2026): new PIN, sign-in and account, and wrong numbers fixed

New screens:
- PIN: a path climbs the mountains as you type. Sign-in and the welcome share the same scene.
- Account, photo, circle and the tour are redone in the compact style. The welcome buttons work again after signing in.

Money bugs found in a full check of the forms, all fixed and tested:
- Adding to a property you already have set its value to zero.
- Editing the name or note of a sold property brought it back as owned.
- Changing or removing an account's interest rate lost the interest earned so far.
- An "Other" asset saved without a quantity could not be sold, and buying more lost its first cost.
- A sold holding, or an account at zero, could not be renamed or edited.
- Correcting the amount of a property sale did not update its profit.
- Crude oil: a litre counted as a barrel.
- Folio saved gold and silver in the unit used last, not the holding's own, and a new silver holding opened as gold.
- Income: changing its kind after choosing USD turned the amount into rupees.

Accounts and sync:
- Signing in to a new account and importing now brings your spending too, not only assets and debts.
- When a session ended by itself, the account's records replaced this device's own. They stay apart now.
- Signing out on one device no longer signs out the others, and keeps the right currency and font.
- The new-password sheet opens above the PIN screen, and sign-in messages are no longer hidden.
- Closing the import question with Back no longer stops syncing.
- Your own photo is no longer replaced by the Google one at start.
- Two quick taps on the circle switches no longer share something you turned off. A friend's net worth past 400 days is current.

Settings, notifications and admin:
- A notification switch that could not be saved goes back and says so.
- The admin rows come back when the connection does. A look just published is not replaced by an older copy, and "New visitors start in" works.
- New exchange rates show at once.

## v7.4.0 (Dec 23 2026): new Settings

- Settings is rebuilt: compact rows in clear groups, no capital headings, and the current choice shown on each row.
- Dark, light and auto are small pictures of the real scene.
- Font: every choice is shown on a real amount. Currency has three tabs: shown in, stored in, and rates.
- Admin and Update history are redone in the same style.
- Two columns on a computer, one on a phone or tablet.
- The Folio button starts tucked at the edge, so it does not cover switches.
- Fixed: the text on the sign-in buttons was pushed to the left.

## v7.3.0 (Dec 23 2026): app fixes and new forms

Fixed in the Android app:
- The PIN screen was laid out sideways. It is stacked and centred again.
- The space for the status bar and the bottom bar was counted twice, so every page had an empty strip above the header and under the tabs. Both are gone.
- The Folio button at the edge shows its mark while tucked, and covers less of the page.

New forms:
- Add asset shows six types as tiles, then only the fields that type needs.
- Buy, sell, deposit, move money, price and edit entry share one layout. What will be saved, with the total, always sits above the button.
- Mistakes are marked on the field itself. A bigger icon list with search.
- Checked against the old forms: 19 kinds of entry give exactly the same numbers.

Database: the server was given its rights on `site_look`, so published looks load (the first hour of v7.2.0 could not).

## v7.2.0 (Dec 23 2026): the Look studio

Settings > Look studio (admins only). You change the site beside the real app, see it at once, and publish it to everyone when you like it.

- Looks: eight ready ones to start from, and whether new visitors start in dark or light.
- Colour: accent, page, cards and text for dark and light, gain and loss, and each kind of asset. Text on your colours is kept readable by itself.
- Size: spacing, all text, big figures, corners and typeface.
- Motion: on or off, quicker or slower, and which sky Home shows.
- Pages: the order of the tabs, which pages and sections show, and the order of Home.
- Words: tap any label, title or button in the app and write your own words.
- More: every look you published with Bring back, the standard look, and your own css.
- Until you publish, only you see the changes. Undo steps back, the eye shows the live look while held, and closing keeps a draft.
- Safe by design: only an admin can publish, the server checks every value, and a look cannot load outside files.

New in the database: the table `site_look`. Only the server reads or writes it.

## v7.1.0 (Dec 23 2026): compact and smooth

The new look kept, at the tight spacing you like, and much lighter to move around in.

- Text, spacing, buttons, rows, header and tab bar are smaller on every page, close to the old density.
- Scrolling holds 60 frames a second on a slowed-down phone test. The browser was restyling the whole page on every frame; that work fell from 451 to 5 milliseconds.
- A tab answers the moment you touch it, and a page you come back to appears without being drawn again.
- All entries: the name and amount of each entry show again. They were hidden since 7.0.0.
- Upcoming bills: the due date shows again. It said "No due date" since 7.0.0.
- For later: every size and space now comes from one scale, so the admin panel can control it.

## v7.0.0 (Dec 23 2026): the new Paisafolio, part 1

A redesign from zero, arriving in parts. This one brings the new Home, Assets, Spending, Debts, Plan and Reports.

- Home: your net worth line is a ridge under a sky that follows the time of day. Touch it to read any day.
- Assets: holdings grouped by type with their share, gain and price line. Cards or table.
- Spending: one month at a time, with each day, where it went, bills and every entry.
- Debts: both directions on one bar, so you see who owes what at a glance.
- Plan: goals drawn as a climb, a habit board, and recurring items in one place.
- Reports: what you put in against what it is worth, returns, past sales and the outlook.
- New default typeface (Anek Latin). A font you chose in Settings stays.
- All seven pages are still one tap away. No figures changed.
- Server: prices, notifications, snapshots, admin and AI rewritten and checked against the old ones. A notification sent without a valid person no longer goes to everyone. Browser push only contacts real push services.
- Still in the old style until the next parts: Settings, the add and edit forms, account, Folio, search, backups and export.
- To go back: the last version before this is v6.20.2 (`fd90f63`).

## v6.20.2 (Dec 20 2026): Escape closes the Folio chat list first

- In Folio, Escape now closes the chat list, then the model menu, before it closes Folio itself.
- Correction to v6.20.1: edits to spends that use an account already follow the net-worth line, because those spends are ledger transactions. Only spends with no account are not covered.

## v6.20.1 (Dec 19 2026): the net-worth line follows edits to old entries
- Owner request: changing the date or amount of a purchase (or deleting an entry) should
  change the Home graph and the period change.
- Each daily reading now remembers the ledger total it was taken against (`led`, stored with
  the reading and synced). When an older entry is moved, edited or deleted, the difference
  since the reading is added to it, so the line and "change in net worth" follow the edit.
  Readings without it (older ones) are left as recorded; the job's readings while the app
  was closed inherit the last known. The job keeps the value when it rewrites a day.
- Moving an entry in place (same count, same total) used to leave a stale cached line;
  the cache now keys on every entry's date and amount.
- Before the first reading the line eased nowhere: it showed cost, then jumped to value at
  the first reading (the spike at the right edge). It now eases from cost toward that first
  reading, like late entries already did.
- Not covered yet: editing a spending or income entry does not rewrite old readings.

## v6.20.0 (Dec 19 2026): Folio remembers conversations, several AIs, cards re-open
- Folio cards ("Review and save", "Edit", buy/sell) no longer lock after the first
  open. They keep their buttons and show "Opened before", so you can open the form again.
- Conversations are saved. The menu button in Folio opens a list grouped by Pinned,
  Today, Yesterday, Previous 7 and 30 days, Older, with search (titles and message text),
  rename, pin, copy as text and delete (one or all). The pencil starts a new chat. A chat
  is only created once you send something, and is named from your first message.
- Chats are kept on the device per account and sync to the account through a new
  `ai_chats` table, so they follow you to another device. Until that table exists
  (owner action below) they stay on the device and the drawer says so.
- Settings > AI models and keys: add as many AIs as you want (name, provider, key, model),
  pick the active one, edit or delete. The model pill in the Folio header switches
  instantly, and each chat remembers its pick. The single key from older versions moves
  over by itself.
- Keys are not synced silently. "Back up keys to your account" locks them on the device
  (AES-GCM, key from your passphrase via PBKDF2, 210,000 rounds) before upload, so the
  database only holds ciphertext; "Restore keys" on a new device needs the same passphrase.
  Forgetting it just means adding the keys again.
- OWNER ACTION: run the two new blocks at the end of `schema.sql` (tables `ai_chats` and
  `ai_vault`, both locked to the signed-in user) in the Supabase SQL editor.

## v6.19.4 (Dec 18 2026): notifications show your currency, Android 2.5.1
- Push notifications now convert amounts into your display currency. They used to
  print the stored NPR figure with a "$" sign: Rs. 1,28,956 came out as "$1,28,956".
  They use the same symbols as the app ("Rs." for NPR), the same rates (your custom
  rate if set, else the live rate) and en-US grouping for non-rupee currencies.
- "Up X today" and the weekly and monthly changes appear only when there was a real
  reading before. A first reading after an empty account used to show the whole net
  worth as "up today".
- Android 2.5.1: a new status-bar icon that fills its space (the old one reused the
  launcher artwork with its padding, so it was tiny), tinted in the app's amber.

## v6.19.3 (Dec 18 2026): fewer "price service" failures
- Server logs showed CoinGecko refusing our crypto price proxy (rate limit, 17 times today), which shows up as "Couldn't reach the price service".
- Responses are now cached by Vercel's CDN for 60 seconds across all users (before, only per browser). Far fewer requests reach CoinGecko.
- When CoinGecko refuses or times out, the proxy answers with its last good result from the past 30 minutes instead of an error. Errors themselves are never cached.
- Snapshot check: the date errors in the logs are all from before yesterday's fix; tonight's runs will confirm it.

## v6.19.2 (Dec 18 2026): admins see which app versions are in use
- Owner request ("for admin also everything"): Admin > Overview now lists devices with notifications by platform, and Android ones by app version (for example "2.5.0: 3, older: 1"), next to the latest version the site offers. "older" means 2.4.2 or earlier, which don't report a version yet.
- Each device sends its app version when it registers for notifications (refreshed on every sign-in). New column `push_devices.app_version` (max 20 characters); mirrored in schema.sql.

## v6.19.1 (Dec 18 2026): security review (owner asked "is everything safe?")
Checked, no change needed:
- Secrets: no API key, cron secret or Supabase key in any client file or the public repo. AI keys are each user's own, sent per request and never stored on the server.
- Database: every table has row-level security. A user can never make themselves admin (a trigger reverts role changes). The friend view and the three sharing functions only return your own or accepted friends' data, and never email or role.
- Server: every endpoint is rate limited per IP and refuses other websites. The cron endpoints need the secret. Admin actions check the signed-in user's admin role on every call and validate ids. AI images are limited to JPG, PNG or WebP under 3 MB.
- Site headers: strict Content-Security-Policy (no outside scripts, no framing), HSTS, nosniff and a locked-down Permissions-Policy.
- Android app: the JS bridge answers only while the HTTPS app page itself is loaded. Other links open in the browser. File access and cleartext traffic are off, as is debugging in release builds. Updates install only if signed with the same key.
Owner actions still open:
- Supabase > Authentication > Passwords: turn on leaked password protection.
- Vercel > Firewall: optionally add a rule so the app's own traffic is never challenged. Rate-limit "User-Agent contains PaisafolioAndroid/" to 300 requests a minute per IP, then add a bypass for the same user agent below it. The app now recovers on its own, so this is optional.
- Revoke the AI keys that were pasted in chat earlier and make new ones.

## v6.19.0 (Dec 18 2026): Folio reads photos, records buys and sells, asks before guessing
- Owner request: a smarter Folio that understands images, records entries from what you say, asks when it is unsure, and always shows a confirmation first.
- Photos:
  - A new photo button next to the message box (pasting an image works too). The photo is shrunk on the device to about 1600px JPEG before it is sent.
  - Folio reads receipts, bills, bank or wallet screenshots and trade confirmations, says in one line what it read, and fills in the entries.
  - Works with every provider that supports images (Gemini, OpenAI, Claude, Cohere vision, OpenRouter). If the chosen model can't read images, the error says to pick one that can.
  - The server only accepts JPG, PNG or WebP base64 under about 3 MB.
- Investment buys and sells: "bought btc for 500 dollars when it was 60000" or "sold 20 kitta NABIL at 540".
  - Folio works out the missing number from any two of quantity, price and total, and shows the arithmetic.
  - The card shows the holding, quantity, price per unit, total and date.
  - Save records the trade through the normal Record Buy/Sell form, so all its checks still apply (enough cash, enough units to sell, units).
  - A coin or stock you don't hold yet opens Add Asset with the type, search, quantity, price, currency and date filled in. You pick the exact coin so live prices work.
- Asks instead of guessing: it lists everything it still needs in one message (amount, person, which holding, two of quantity/price/total, the exact day for a vague past date), and never invents a price or date. The current price is never used as a past purchase price.
- Fixed: Folio's entry cards and charts had lost their styling in v6.5.0 (the same accident as pull to refresh), so they showed as plain text. Restored.

## v6.18.0 (Dec 18 2026): Android 2.5.0, pull to refresh fixed, security-check recovery
- Owner's screenshots: the app showed "Vercel Security Checkpoint, Failed to verify your browser (705)", then an unstyled page. Vercel's built-in bot check sometimes challenged the app.
  - Service worker: when the site answers with an error or a bot check instead of the app, the last good cached copy is used. Before, the check page replaced the stylesheet.
  - Page: if the stylesheet still didn't load, the page reloads once by itself.
  - App: while a check page is showing, the splash stays up. It retries twice, then shows "Couldn't reach Paisafolio" with Try again and Open in browser.
  - Not done (no permission from here): a Vercel firewall rule for the app. See the owner action in the summary.
- Pull to refresh was broken in two ways:
  - Its indicator styles were lost when the navigation was restored in v6.5.0.
  - Pulls starting on the chart or on any sideways-scrolling row were ignored, which is most of the top of Home.
  - Now a mostly vertical pull from anywhere at the top refreshes. Sideways swipes still go to the rows and carousels.
- Android 2.5.0 (versionCode 11):
  - New splash: the orange P lands, the white chart swoosh draws on left to right, "Paisafolio" rises letter by letter in the typeface picked in Settings (Poppins by default), and a thin line moves while the page loads. The pulsing glow is gone. With animations turned off in Android, everything shows at once.
  - On the light theme the swoosh is drawn dark so it is visible.
  - In-app updates: the site publishes `/apk.json`. The app offers a newer version once, and Settings > Android app shows the version with a manual check. "Update now" downloads in the app and opens Android's installer, which only accepts an APK signed with the same key. Version 2.4.2 opens the download in the browser instead.
  - The app's user agent now carries its exact version (PaisafolioAndroid/2.5.0).
  - The offline and problem screens use the same logo and typeface.

## v6.17.0 (Dec 18 2026): update history for admins, Android handover guide
- Owner request: Settings > Update history (admins only) lists every version from this changelog with its date, notes and screenshots. It has search, the newest entry open, and tap-to-enlarge screenshots. Android and schema entries are included too.
- Screenshots live in `updates/<version>/` with captions in `updates/index.json` (WebP, test data only). Backfilled for v6.13.6 to v6.17.0.
- `android/README.md`: full build and handover guide (tools, keystore, Firebase config, bridge methods, push routes, release checklist), so anyone can continue the app. The keystore, its password and firebase.properties were given to the owner privately and are not in the repo.

## v6.16.0 (Dec 18 2026): past-dated entries no longer look like they happened today
- Owner's report: they typed in old purchases today with their real (past) dates, but Home showed everything as bought today: the chart jumped at the right edge, "Today" was +$802 and the 30-day change was +619%.
- Cause: the daily net-worth readings only contain what had been typed in on that day, and the chart treated each reading as the full truth.
- Fix: every entry's id carries the moment it was typed in. When a reading comes before an entry that is dated on or before that reading, the entry is added back into it. The entry is valued from its cost on its date, easing toward today's value, because past prices aren't stored. The chart now climbs smoothly, and "Today" compares against the corrected reading.
- Daily P&L (calendar, Reports): a holding changed by entries typed in later is left out of the days the app can't know about, instead of its whole value counting as one day's gain. Money moved between two readings that are days apart is now counted (it used to count only flows on the exact reading day).
- Fallback for entries without a creation time: a holding missing from a reading that has per-holding values counts as typed in later.
- Removed the now-unused pnlFlowsByDay.

## v6.15.1 (Dec 18 2026): total in Edit Transaction, faster database rules
- Owner's screenshot: Edit Transaction now shows the same "→ total: … USD" line (or the per-unit price in Total price mode) under the price. It updates on typing, on switching mode, and after "Use live price". Record Buy/Sell and Edit share one helper.
- Database: all 53 "row belongs to me" security rules now read the signed-in user once per query instead of once per row (Supabase performance advisor). Rules mean exactly the same. Also added the missing index on announcements.created_by. Mirrored in schema.sql.

## v6.15.0 (Dec 18 2026): date format setting, DD/MM/YYYY by default
- Owner request: new Settings > Date format with DD/MM/YYYY (default), MM/DD/YYYY and YYYY/MM/DD. It is saved with the account's settings, so it follows you across devices.
- Typed date fields follow the chosen order with the same smart typing:
  - DD/MM: `0907` and `97` become `09/07/`, and `090726` becomes `09/07/2026`.
  - Out-of-range numbers cap: a day of `32` becomes `31`, a month of `13` becomes `12`, and a day too big for the month is brought down once the month is known (`3102` becomes `29/02`).
  - YYYY/MM/DD: `26` becomes `2026/`, and `2679` becomes `2026/07/09`.
- Shown dates follow it too: day-first ("18 Dec 2026") for DD/MM and YYYY/MM/DD, and "Dec 18, 2026" for MM/DD. This covers lists, charts, share images, and the backup and export notes.
- Changing the format updates every open date field straight away.

## v6.14.0 (Dec 18 2026): type dates quickly
- Owner request: every date field (all 15: spending, assets, buy/sell, debts, goals, recurring, edit, home custom range) can now be typed as mm/dd/yyyy and formats itself as you type. The calendar button on the right still opens the normal date picker.
- How typing is read:
  - Month: `7` becomes `07/` at once; `1` waits for a second digit; `13` and above become `12`.
  - Day: `0709` and `079` become `07/09/`. Days are capped for the month: `0431` becomes `04/30`, and a `3` after February becomes `02/03`.
  - Year: `07092026` becomes `07/09/2026`, and `070926` also becomes `07/09/2026` straight away. Only `19` and `20` wait, because they could be the start of a four-digit year; leaving the field turns them into 2019/2020. Two-digit years more than 25 years ahead mean the 1900s.
  - No year (`0709`, then leave the field) means this year. Feb 29 in a non-leap year becomes Feb 28.
  - Anything that is not a date flashes red and goes back to what the field had before you started typing. Backspace works through the slashes normally.
- Built once in app.js (dfEnhance), so it applies to every date field, including ones drawn later. The real date input stays underneath, so the saving code did not change.

## v6.13.6 (Dec 18 2026): total shown in Record Buy / Sell
- Owner's screenshots: Add Asset shows "→ total: 4.97 USD" under the price, but Record Buy and Record Sell did not. They now show the same line: the total when entering price per unit, or the per-unit price when entering a total. It hides when quantity or price is empty, for Income, and for assets without a quantity.

## v6.13.5 (Dec 18 2026): net-worth snapshots after local midnight
- The 2-hourly snapshot (and the app's own sync) failed every night between local midnight and 05:45 in Nepal: the day there is already "tomorrow" while the database's date check used UTC today, so 8 snapshots were rejected Dec 14-17. The check now allows one day ahead (any time zone), so those readings save under the correct local date. Applied to the database and mirrored in schema.sql.

## v6.13.4 (Dec 14 2026): no lost notifications after updating the app
- The first hourly run (16:15 UTC) worked, but it delivered today's daily summary to the phone's old 2.2 inbox registration, which a Firebase-enabled app never checks. When the app now registers with Firebase, it removes the account's old inbox-only registrations. The stale row was removed by hand.

## v6.13.3 (Dec 14 2026): smoother tour and start-up, APK 2.4.2
- Tour step 3 ("The short version") was skipped on a new account because the insights strip is empty; it now points at the totals tiles when there are no insights yet, so all 9 steps show.
- The tour card no longer jumps: between steps it fades out, the page and scroll settle, then it is placed once and fades back in. Scroll updates are ignored while it is between steps. Reduced motion gets a plain fade.
- In the Android app the website's own splash is hidden, and the app's splash waits for the page to say it has painted (up to 8-12 s) instead of closing after a fixed 2.5 s, so there are no longer two loading screens one after another.

## v6.13.2 (Dec 14 2026): no false "big move" alerts
- The big-moves alert compared whole net worth day to day, so adding a large asset looked like a 50% market jump. It now adds up price changes only on assets held both days, and says "Your holdings are up/down X% today". Tested: a new asset alone sends nothing; +10% and -6% price moves alert; 2% does not.

## v6.13.1 (Dec 14 2026): APK 2.4.1, the app asks for notifications on first start
- 2.4.0 only asked after a fresh sign-in, so updating while signed in never asked. Now the app asks once on its first start (after the splash and any fingerprint lock).
- When Android allows notifications and someone is signed in, they turn on by themselves (no trip to Settings). Turning them off in Settings is remembered, so they don't come back on by themselves.

## v6.13.0 (Dec 14 2026): APK 2.4.0, instant notifications
- The app now has its Firebase settings (from the owner's google-services.json, kept in android/firebase.properties, not committed) and the server has FIREBASE_SERVICE_ACCOUNT, so Android notifications arrive the moment they are sent.
- GET /api/push also says whether Android push is set up (android: true/false).
- The site's Android download (Paisafolio.apk) is 2.4.0.

## v6.12.1 (Dec 14 2026): "Install" downloads the real Android app
- On Android phones, Settings > "Download the Android app" downloads Paisafolio.apk (served from the site, always the latest build; android/build.sh copies it) instead of making a Chrome shortcut. Other devices keep the browser's install option; inside the app the row is hidden.

## v6.12.0 (Dec 14 2026): APK 2.3.0, Google's sign-in sheet and Firebase push
- The Android app now builds with Gradle (android/build.gradle), so it can use Google's libraries.
- "Continue with Google" in the app opens Google's own account sheet (Credential Manager) with names and photos. If that fails on a phone, the old account list is the fallback.
- Firebase push is back for instant notifications: the server sends data messages (api/_fcm.js, FIREBASE_SERVICE_ACCOUNT) and the app shows them even when closed. Until the app's Firebase settings and the server key are in place, the 30-minute inbox check keeps working.
- After the first sign-in, the app asks for notification permission by itself (once) and turns notifications on if allowed.

## v6.11.1 (Dec 14 2026): Google sign-in shows Paisafolio
- The redirect URIs are now on the Google client, so SB_GOOGLE_DIRECT is on again: the Google screen says "continue to Paisafolio" instead of the Supabase address. Checked live.

## v6.11.0 (Dec 14 2026): notifications in the Android app (APK 2.2.0)
- No Firebase needed. The server queues Android messages in push_inbox; the app collects them every 30 minutes in the background (JobScheduler, survives reboots) and whenever it opens, then shows them as normal Android notifications that open the right page.
- Each install has its own random 256-bit device key; /api/push GET with X-Device hands over that install's messages once and deletes them. Unknown keys get 410 and the app stops checking.
- Settings > Notifications in the app asks for Android's notification permission (Android 13+), then works like the website: pick kinds, send a test, turn off. Signing out turns it off.
- Removed the Firebase sender (api/_fcm.js); FIREBASE_SERVICE_ACCOUNT is no longer used.

## v6.10.1 (Dec 14 2026): Google sign-in works again
- The website's direct Google sign-in hit redirect_uri_mismatch because the site's address is not yet on the Google client. It is now behind SB_GOOGLE_DIRECT (off), so sign-in uses Supabase's Google flow again. Turn it on after adding https://paisafolio.vercel.app/ as an authorized redirect URI.

## v6.10.0 (Dec 14 2026): notifications
- Settings > Notifications turns on push for this browser (Chrome, Edge, Firefox, Android Chrome, installed iPhone app). Each device picks its own kinds: bills, debts, daily summary, weekly summary, monthly report, goal milestones, big market moves, news.
- Web Push is sent by the server itself (api/_webpush.js, RFC 8291 encryption with a VAPID key derived from CRON_SECRET), so no Firebase setup is needed for the website.
- /api/notify runs hourly (pg_cron, 15 past) and uses each device's time zone: bills and debts due today or tomorrow, overdue debts on Mondays, monthly report on the 1st, goals at 25/50/75/100%, assets moving 5%+ in a day (9am to 9pm); daily and Sunday weekly summaries (8pm to 11pm). notify_log stops repeats.
- The service worker shows pushes and opens the app on tap. Signing out removes this device's subscription.

## v6.9.0 (Dec 14 2026): admin
- Admins (profiles.role = 'admin', settable only on the server) get Settings > Admin:
  - Overview: users, active this week, new sign-ups, Google vs email, unconfirmed emails, devices with notifications, record totals.
  - Users: search, see each account's activity and record counts, make or remove admins, send one person a notification, delete an account (and all its data).
  - Announce: post a banner that shows at the top of Home for every signed-in user until they dismiss it, optionally also as a push notification; hide, show again or delete past ones; send yourself a test notification.
- /api/admin checks the caller's session and role with the service role on every call; the app only hides the row.
- Database (schema.sql section 20): announcements and push_devices tables, admin_user_counts() for the service role only.
- Server push sender (api/_fcm.js, api/_push.js) for Firebase Cloud Messaging; it switches on once FIREBASE_SERVICE_ACCOUNT is set in Vercel.

## v6.8.0 (Dec 14 2026)
- Google sign-in on the website now goes straight to Google and comes back to paisafolio.vercel.app, then trades Google's ID token for a session (with a nonce). Google's screen now names paisafolio.vercel.app instead of the Supabase address, and shows "Paisafolio" once Google verifies the app's branding. The Android app keeps its native account picker.
- New Privacy Policy (privacy.html) and Terms of Service (terms.html) pages, needed for Google's brand verification. Linked under the sign-in sheet and at the bottom of Settings.
- New email templates for Supabase (sign-up, invite, magic link, email change, password reset, code): plain content, no box, no outer spacing.

## v6.7.1 (Dec 14 2026): new accounts
- The app now uses the new Supabase project (Mumbai) and the new Google sign-in client, both under paisafolio@gmail.com. Unique's and Tika's data was copied over with the same user IDs; everyone else was removed.
- supabase.js no longer carries a built-in copy of the old project's address and key; it reads only sb-config.js.
- Server functions run in Mumbai (vercel.json regions: bom1), next to the database.

## Schema (Dec 14 2026)
- schema.sql now grants table access explicitly (section 19), so it works on a new Supabase project created with "Grant API access to new tables automatically" turned off. Signed-in users get row access (still limited to their own rows); anon gets none; the service role gets everything.

## v6.7.0 (Dec 14 2026)
- Admin page removed entirely: admin.html, admin.js, api/admin.js, the server-side key store (api/_aiconfig.js, api/_adminAuth.js) and their styles.
- Folio now runs on each user's own AI key. Settings > Folio > Your AI Key: pick a provider, paste a key, Check key (lists the models that key can run), pick a model, Save.
  - Providers: OpenAI, Anthropic (Claude), DeepSeek, xAI (Grok), Google Gemini, Groq, Cerebras, Mistral, OpenRouter (hundreds of models), Together, Cohere. Free or paid.
  - The key is kept only on that device (not synced, not in exports or backups). Each request passes it through /api/ai to the provider; the server never stores or logs it.
  - If the chosen model is busy, Folio tries the provider's other recommended models.
  - Without a key, Folio says so and offers an "Add your AI key" button; auto-categorising simply stays off.
- schema.sql now drops the old ai_providers table, which held the keys entered in the admin page.

## v6.6.0 and Android 2.1.0 (Dec 14 2026)
- Launcher icon smaller: the logo inside the Android icon went from 90% to 74% of its canvas, the themed (monochrome) icon from 80% to 66%, and the installed web app now has its own padded maskable icon.
- New splash on Android: a soft amber glow fades in behind the logo, the logo eases up into place, and the "Paisafolio" wordmark rises in under it. The glow breathes slowly while the page loads, then the logo lifts slightly and the whole screen fades into the app. It plays the same on every Android version and honours the system animation setting.
- Google sign-in in the Android app now opens Android's own Google account list instead of the browser. The app gets a Google ID token and trades it for a Supabase session. If that fails for any reason, it falls back to the old browser sign-in. Needs a one-time setup in Google Cloud (see the owner notes below).

## v6.5.0 (Dec 14 2026)
- Navigation put back the way it was, as the owner asked: header with AI, search, hide balance, theme and account buttons; 7 tabs in the phone bottom bar; the plain 7-item sidebar on desktop. The Menu drawer is gone.
- Kept the later fixes: no cloud push per tab tap, Android bar colours follow the theme, charts redraw when balances are hidden.

## v6.4.0 (Dec 14 2026)
- Font sizes tidied: every half-pixel size rounded to a whole pixel (198 spots in styles.css, app.js, index.html). 29 distinct sizes became 21. Checked all 7 pages at 360/390/768/1024/1440px and all 15 sheets at 360px: no overflow, no errors.

## v6.3.6 (Dec 14, 2026)
- Two tiny labels made readable:
  - The "Not synced" tag on table rows went from 6.5px at half opacity to
    8px.
  - The weekday letters in the habit tracker went from 7.5px to 8px.
  - Checked at 360px and desktop: no overlap.

## v6.3.5 (Dec 14, 2026)
- The 3M and 6M chart ranges are exact at month-end. On May 31, 3M started
  on Mar 3; it now starts on Feb 28.
- Checked, no change needed:
  - Display currency round trip: a $10 spend is stored as Rs.1,410 and
    shows as $10 again, including in the edit form.
  - Goals and Ask Folio entries convert the same way.
  - Budget pace and forecast maths.

## v6.3.4 (Dec 14, 2026)
- Extra guard on recurring items: before recording one, the app checks
  whether an entry for that item on that day already exists (for example,
  from another device). If it does, it just moves on to the next due date.

## v6.3.3 (Dec 14, 2026)
- Recurring items (rent, SIPs and so on) could be recorded twice if you use
  two devices. Each device ran the due item from its own copy before
  fetching the other's update.
  - Now, when signed in and online, due items wait until the app has
    fetched from the cloud, then run once.
  - Offline or signed out, they run straight away as before.
  - If the cloud can't be reached at all, they run after 20 seconds.

## v6.3.2 (Dec 14, 2026)
- Your profile (name, username, currency, fonts) is sent to the cloud only
  when it changes. An idle sync is now 3 requests.

## v6.3.1 (Dec 14, 2026)
- A sync with nothing changed now makes 4 requests instead of 11. Tables
  that haven't changed since the last sync are skipped entirely.

## v6.3.0 (Dec 14, 2026)
- Holdings with many transactions open fast. The history table shows the
  newest 100 rows, with a "Show all 1,513 transactions" button underneath.
  - Totals at the bottom still count every transaction.
  - Tested with 1,500 transactions at phone speed: opening went from 2.0 s
    to 0.23 s.
- The history is now sorted by date, newest first. Before, it was in the
  order entries were typed, so a back-dated entry jumped to the top.

## v6.2.8 (Dec 14, 2026)
- Goals, on the 29th to 31st of a month:
  - The projection chart showed months like "Jan, Mar, Mar, May, May".
    Now "Jan, Feb, Mar, Apr".
  - "You reach it by …" could name a month too late (Jan 31 + 1 month said
    March). Now February.

## v6.2.7 (Dec 14, 2026)
- Same protection across a restart. If you closed the app while offline with
  unsent edits, the next start-up fetch used to replace them with the cloud
  copy. Now the app remembers (per account) that it has unsent work, and
  sends it before fetching.
  - Limit: an item you deleted offline before a restart may come back once.
    Deleting it again works.

## v6.2.6 (Dec 14, 2026)
- Data-loss fix: edits made while offline could vanish when the connection
  came back. The "back online" refresh fetched the cloud copy, and that
  copy replaced your newer local edits before they were sent.
  - Now any fetch first sends this device's unsent changes.
  - If sending fails, the fetch is skipped and your local data is kept.
  - Reproduced the loss on the old code with a mock server; it is gone on
    the new code.

## v6.2.5 (Dec 14, 2026)
- Settings (budgets, categories, habits and so on) are now sent to the cloud
  only when they changed on this device. Before, every sync sent them, so a
  device with old settings could undo a change made on another device.

## v6.2.4 (Dec 14, 2026)
- When you come back to the app after 5 minutes or more (signed in and
  online), it now sends your changes and then fetches changes made on your
  other devices. Before, it only fetched at start-up or when you pressed
  refresh.
  - It waits if a form is open, so nothing you're typing is replaced.
  - If sending fails, it does not fetch, so your unsent changes are kept.

## v6.2.3 (Dec 14, 2026)
- Multi-device safety fix for cloud sync. Before: suppose a phone was left
  open in the background while you added things on a laptop. When the phone
  woke up and synced, it deleted the laptop's new items, because the phone
  had never seen them. (They went to the 30-day bin, not gone for good.)
  - Now a sync deletes only items this device knew about at its last sync
    and you have since removed.
  - Items another device added are left alone until this device pulls them.
  - "Clear all data" still clears everything.
  - Checked against a mock server: another device's row is kept; a local
    delete still syncs; with no sync baseline nothing is deleted; Clear All
    still clears.

## v6.2.2 (Dec 14, 2026)
- Live prices refresh every 90 seconds. Each refresh used to start a full
  cloud sync (about 11 requests), so roughly 440 requests an hour while the
  app was open and signed in.
  - Now a price refresh still saves on the phone every time, but syncs to
    the cloud at most once every 10 minutes.
  - Your own edits still sync right away.
  - Price-only changes just move today's net worth, which the server job
    also records.

## v6.2.1 (Dec 14, 2026)
- Sync bug fixed: every cloud sync re-uploaded all your transactions, even
  unchanged ones. A sync is meant to send only what changed. Each
  transaction was copied with an extra marker before the check, so the
  copy never matched the last-synced fingerprint.
  - Now only new or edited transactions go up. With 3,000 transactions, an
    idle sync sends 0 instead of 3,000.
  - Edits, additions and deletions still sync. Checked against a mock
    server: 1 edit + 1 new → 2 rows sent; 1 deleted → 1 delete.

## v6.2.0 (Dec 14, 2026)
- Switching tabs no longer saves your whole data, and no longer starts a
  cloud sync 1.5 s later when you're signed in. Before, every tab tap
  re-sent all 7 tables to the server. The last page you were on is still
  remembered.
- Faster pages with lots of data. Tested with 6,000 spends, 3,000
  transactions and 3 years of history, at phone-level CPU speed:
  - Spending page: 228 ms → 153 ms.
  - How: month lookups and date labels are cached, and the card arrival
    animation and the tab indicator no longer force extra layout passes.
- A broken date now shows blank instead of the words "Invalid Date".

## Android 2.0.2 (Dec 14, 2026)
- Security: the app's native bridge (biometric lock, hide-from-recents,
  haptics, save to Downloads) now answers only while the screen shows
  https://paisafolio.vercel.app itself. Before, any Supabase-hosted page
  opened inside the app during sign-in could also call it. For example, it
  could have switched off the fingerprint lock.
- Deep links were checked as well and were already safe: the host is
  verified, and values passed into the page are quoted.
- Sheets checked for leaks (10 sheets opened and closed 160 times): flat.
- Install over 2.0.1. It is signed with the same key, so your data stays.

## v6.1.4 (Dec 14, 2026)
- Fixed two small leaks found by switching pages 46 times in a row:
  - Every Reports visit added another scroll listener and another size
    watcher to the category table. Now they are added once.
  - Every page visit added an "animation finished" listener to each card.
    Leaving a page before its cards finished arriving left those listeners
    behind. Now each card gets one listener. It also no longer clears early
    when a child's animation ends first.
  - Result: event listeners stay flat (738) instead of growing about 6 per
    round. Chart count and page nodes were already flat.

## v6.1.3 (Dec 14, 2026)
- Ask Folio: when a reply contains a fenced code block (```), it now shows
  as a grey box that scrolls sideways, instead of raw ``` marks with the
  code wrapped as plain text. Checked at 320, 390, 768 and 1280 px.

## v6.1.2 (Dec 14, 2026)
- Admin page, Users tab: on a phone, a long email no longer pushes the
  "joined" date out of view. The email now shortens with "…" and the date
  always shows.

## v6.1.1 (Dec 14, 2026)
- Removed two unused CSS rules left from earlier redesigns (the old blank
  lock-screen key and the old AI header button). A sweep found no other dead
  functions or classes.

## v6.1.0 (Dec 14, 2026)
- The cloud-sync scripts moved from <head> to the end of the page, so they
  cannot hold up the first paint. Run order is unchanged. Measured on the
  live site (slow 4G, slow phone): first paint about 2.0 to 2.3s, both
  before and after, so no visible speed change; kept as a safe default.

## v6.0.0 (Dec 14, 2026)
- Light theme: orange text (amounts owed to you, "See all", "Categories",
  goal %, active tab) is a deeper amber, #A86200, so it reads at 4.8:1 on
  white instead of 2.9:1. Buttons keep the bright orange.

## v5.99.0 (Dec 14)
- Recurring plans on the 29th to 31st keep their day. Before, a plan on the
  31st went Jan 31, Feb 28, then stuck on the 28th. Now: Feb 28, Mar 31, Apr 30.

## v5.98.0 (Dec 13)
- Importing a backup keeps a setting only if it has the right type. Strings
  are capped at 64 characters, and currencies must look like a code. A
  tampered backup can no longer store junk settings.

## v5.93.0 to v5.97.0 (Dec 13)
- Amounts under one paisa (e.g. 0.001) are refused everywhere money is
  entered: expenses, debts (add, payment, lend more, edit), recurring plans,
  liquidity balances, buy/sell totals, dividends, and deposits. They used to
  save, show "Rs.0" and still nudge balances.
- Recurring plans refuse negative amounts.
- Goals need a target; one without showed "Rs.0 left, 0.0%".

## v5.92.0 (Dec 13)
- Light theme green and red text darkened slightly for 4.5:1 contrast.

## v5.91.0 (Dec 13)
- Line charts use monotone curves, so a trend can no longer dip below the
  real data just before a rise.

## v5.90.0 (Dec 13)
- Assets: group headers hide "+Rs.0 (+0.0%)" when there is no gain.

## v5.89.0 (Dec 13)
- Spending: title "Spending" (was "Spendings"); rows without a note no longer
  repeat the category; whole small amounts drop ".00" (Rs.450, not Rs.450.00).

## Checked, no change needed
- Dark theme contrast; offline start; reduced motion; keyboard focus in sheets.
- Long names and huge amounts at 360px; layouts at 360, 768, 1024 and 1440px.
- Midnight and New Year dates in Nepal time.
- Interest maths (simple, compound, flat, part-paid, from due date).
- Average cost and realized P&L.
- Server security: price APIs, cron secret, admin role guard, AI limits.
- Reports page at 360px; Ask Folio chat at 320 to 1280px.
- Hide balance: no amount shows on any page, sheet, tooltip or chart axis.
- CSV exports: names starting with = + - @ are neutralised for Excel.
- App updates: an open app offers "New version ready", and Reload moves to
  the new version and deletes the old cache.

## Open question for the owner
- Debt repayments reduce principal before interest. Many lenders take
  interest first. Left as is; say if you want interest first.
