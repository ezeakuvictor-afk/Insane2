# Insane Internet (flat folder)

Every file sits in this one folder.

- `index.html`: page shell (login overlay, nav bar, inside-home overlay, script tags)
- `style.css`: all styles
- `*.json`: game content you can edit: classes.json, jobs.json, names.json, glimpse.json, market.json, friendzy.json, classifieds.json, finance.json, property.json (house sizes, builders and their prices), events.json, interiors.json (floor plans and furniture with prices)
- `*.js`: the game code, loaded by index.html in this order: utils.js, data.js, character.js, state.js, finance.js, property.js, events.js, place.js, inside.js, furnish.js, social.js, classifieds.js, market.js, business.js, news.js, friendzy.js, layout.js, world.js, ui.js, boot.js
- `layout.js`: random floor plans for every house size. The same seed always gives the same house. Houses built before this update keep their old fixed plan
- `world.js`: multiplayer. Selling houses (to the bank or to other players), the 🌍 World app (player house market and rich list), money sent to real players, and the inbox that pays you while you're offline
- `realfriends.js`: real-player Friendzy. Every player gets a unique `@username` (their display name stays whatever they typed), can search for other players, send and accept friend requests, and text friends. Message history lives in each player's own save
- `firebase-config.js`, `auth.js`, `cloud.js`: Firebase sign-in, email verification and cloud saves
- `firebase.json`, `firestore.rules`, `.firebaserc`: Firebase Hosting and Firestore setup (not served to players)

## Run locally
The game loads its JSON files with fetch, so open it over http:

    python3 -m http.server 8000

then visit http://localhost:8000

## Firestore setup (once)
Firebase console > Build > Firestore Database > Create database (production mode), then:

    firebase deploy --only firestore:rules,hosting

Re-deploy the rules whenever you update the game: multiplayer uses these collections: `houses`, `inbox`, `handles`, `friendReqs`, `friendships`, `dms`, plus `worth`, `handle` and `nameLower` fields on `players`. No indexes are needed.

## Multiplayer trust model
Like the saves, money is calculated on each player's phone. The rules stop strangers reading or deleting your data, stop a house being sold twice, and stop anyone buying their own listing, but a determined cheater who edits their own phone could still mint money. Making that impossible needs Cloud Functions (a paid Firebase plan).

## Friends and texting
Players who were already in the game get their `@username` automatically the next time they open it (it's made from their name, with numbers added if it is taken). They can change it in Friendzy > 🙏 (the last tab). Texts are checked by the rules: you can only message someone you are friends with, and a friendship can only be created by accepting a request sent to you. Messages are polled (every 5 seconds while Friendzy is open, every 30 seconds otherwise), so they aren't instant. Keep an eye on the Firestore free read quota if many players keep the game open all day.

## Shared world (same Glimpse, market and ads for every player)
- `shared.js`: stock and NPC-coin prices, market news, NPC Glimpse posts and stories, and NPC classifieds are all worked out from the **real clock** and fixed seeds, so every phone computes the same thing. No database reads or writes.
- `realworld.js`: real players' Glimpse posts (likes and comments included) and Classifieds listings live in Firestore (`posts`, `listings`) and are fetched every 15 s while Glimpse/Classifieds is open, once a minute otherwise.
- Deploy the new rules: `firebase deploy --only firestore:rules,hosting`.
- Still private per player: coins a player launches themselves, life events, and NPC replies to your own listings.
- Phones with a wrong clock will see prices that are off; the game trusts the device clock.

## World map, party house, profile picture
- `map.js`: the 🗺️ Maps app is a big top-down map of the whole world (not walkable). Drag to move, pinch or +/− to zoom, tap a building or house. Districts: Golden Coast (mansions), Palm Estates (duplexes), Maple Heights (flats), Old Market (self-contains), Mud Flats (single rooms) and Downtown (the three restaurants, the 🎉 Party House, bank, town hall). Every house a player owns shows as a small square with the owner's name (zoom in to read the names). A new house gets a permanent spot in the district for its size and is published to the `plots` collection, so everyone sees it. Tap a restaurant to open its menu, tap the Party House to join (entry fee, Happiness +10, Charisma +1).
- `profile.js`: players add a profile picture on the Home screen. It is cropped to a small square and kept in their own save. It is their character, a circle photo walking around inside homes (😎 until a picture is added).

## Jobs and the economy
- `economy.js`: one economy index for everyone, worked out from the real clock. Job listings are generated every real hour (company, title, pay), a weak economy means fewer openings, lower pay and a lower chance of being hired. You can only be laid off when the economy is weak, and a booming one can give raises. Elite family jobs are never lost.
- Classifieds are real players only: no generated listings, no fake replies.
- Deploy the new rules: `firebase deploy --only firestore:rules,hosting` (adds the `plots` collection).

## Update: square map, Classifieds, economy-driven pay and stocks
- Map is now a square. Every house is a small square with the owner's name on top; the Party House is the biggest building. Everyone gets a fresh spot on the new map the next time they open it (no rules change needed).
- Classifieds is for real players only and has two kinds of listing: job openings and homes for rent.
- The Jobs app lists the game's own jobs. Pay for the job board and for the job you already hold rises and falls with the economy (updated daily).
- Stocks follow the economy index too (coins mostly follow hype).

## Update: Party House and University floors
- `venue.js`: the 🎉 Party House and 🎓 University are walkable rooms like your home. Everyone who is inside appears and walks around, and can type a short message that shows as a speech bubble. The University has no classes: lecture hall, library, student lounge, cafeteria and a courtyard with a fountain. Layouts are in `interiors.json` (`layouts.party`, `layouts.uni`); their furniture is `venueFurniture` (not sold in the furniture shop).
- Party House costs ₦8 once per night (Happiness +10, Charisma +1). Going back in during the same night is free. The University is free.
- Only taps are shared: a player publishes where they stand and where they are heading, plus a heartbeat every 25 s, and other phones walk them there. Players not seen for 75 s disappear. Uses a new `presence` collection.
- Rules changed: new `presence` collection, and Classifieds now accepts `rent` listings (it only allowed job/advert/advisor before, so rentals were never shared). Run: `firebase deploy --only firestore:rules,hosting`
- Rent listings from the Property app are now published to Classifieds for other real players to see. Real players renting each other's homes is not built yet.

## Update: buttons
- The top Leave and zoom buttons are gone. A 🚪 door button sits at the bottom (next to Send in the Party House and University) and leaves the map, your home or a shared floor. Pinch and drag still work on the map.
- On the phone, a round button at the bottom of the screen closes the open app, so players don't have to scroll up.

## Update: World app
- The World app now shows the number of active players at the top and a list of who they are (seen in the last 10 minutes, refreshed every 30 s while open). The Houses-for-sale tab and the Richest tab are gone from the app.

## Update: phone inside the University and Party House
- A 📱 button next to Send puts the walking scene aside and opens the phone (messages, Friendzy, everything). A bar at the top says where you are; tap Back to return to the same spot, or 🚪 Leave. You stay on the floor and other players still see you while your phone is up.

## Update: less crowded overlay
- Time (and your stats) sit top left in the same bar as the place name, the people count is next to the place name, and messages show under that bar. The 📱 and 🚪 buttons are floating circles above the send bar.

## Update: phone floats over the floor
- Pulling out the phone in the University or Party House now shows only the phone; the floor stays visible and tappable around it. The round button at the bottom closes the open app, and on the phone home screen it puts the phone away (so does the 📱 button).

## Fix: players not seeing each other
- Presence no longer compares clocks between phones. A phone drops someone only when their record stops changing for 70 s on that phone (heartbeat every 20 s from a timer, so it keeps beating in the background). Before, a phone whose clock differed by more than 75 s made the other player look "gone".
- Switching apps no longer tears the floor down; the phone re-announces itself when you come back.
- Problems are shown on screen ("You can't see other players: ...", "Other players can't see you: ...") instead of failing silently. The World app shows the real reason too.
- World active list: profiles are stamped with server time and "active" is measured against the newest server time, so wrong phone clocks don't matter. No rules change needed.

## Fix: permission-denied right after verifying an email
- Signing in now refreshes the sign-in token before the game starts. Before, an account that had just verified its email (or verified in another tab) kept an old token that still said "not verified", so every database read and write was refused (permission-denied) for up to an hour: no presence, no player list, nothing shared.

## Fix: ghost players from the last session
- Records left behind by people who closed the game without leaving never change, so a phone now only shows someone after their record changes while it is watching. A new arrival announces itself twice (at once and 1.5 s later) and everyone present answers, so real players show up within a second or two and leftovers never do.

## Players are floating circles
- On the Party House and University floors every player is now just their floating profile-picture circle (no body), with a coloured 😎 circle if they have no picture. Pictures are published once when you walk in to a new `pics` collection and fetched once per player. Deploy the rules again: `firebase deploy --only firestore:rules,hosting`

## Renting homes between real players
- Classifieds: a house for rent from another player now has a 🔑 Rent button. Renting creates a lease (`rentals/{listingId}`, create-only so a listing is rented once). The landlord's phone sees it within ~20 s, takes the listing down and shows the tenant in the Property app. The tenant's phone pays rent every game day through the money inbox (the landlord is paid like any transfer); three missed days = evicted. Either side can end the lease (tenant: Property app > Move out; landlord: Quick notice). While you rent a home you no longer pay the family-rent bill. One rental per player. Deploy rules again: `firebase deploy --only firestore:rules,hosting`

- Removed the "See houses other players are selling" button from the Property app: the World app no longer has a houses-for-sale tab, so it led nowhere.

## Being broke, dying, and the family job
- Every game day your balance is 0 or below: Health -5 (and Happiness -4 as before). At Health 0 you die: a death screen with "Be born again". A Clinic message warns you at 30 health.
- With a balance of 0 or less you cannot enter the Party House, and every purchase already refuses when you can't afford it.
- The family-business job ("… Holdings") can no longer be quit or lost; in a weak economy its pay goes down (and up in a boom) like any job. Saves that lost it get it back once.

## Update: gestures (hug, kiss and more) on the Party House and University floors
- Tap another player's circle. You walk next to them and a menu opens: 🫂 Hug, 😘 Kiss, 🙌 High five, 🤝 Handshake, 💃 Dance, 🥂 Cheers.
- That is only a request. The other player gets Accept / Decline and nothing happens without a yes. It expires after 20 s, or if either of you walks away.
- Both players must stand on the same or touching tiles with floor between them (diagonals need both corner tiles to be floor): no gap, wall or empty space.
- On a yes the two circles slide together, half a tile apart so they overlap, with the emoji floating above them for 5 s. Everyone on the floor sees it. Both get Happiness +2.
- Protocol: new fields on the presence record (gk/gto/gn = my request, ga/gan/gr = my answer). **Redeploy the rules:** `firebase deploy --only firestore:rules,hosting`. Without it, presence writes are rejected.
- Code: gesture section at the end of `venue.js`, `drawGesture` and tap handling in `inside.js`, `#gBox` in `index.html`/`style.css`.

## Update: invite friends to your house (with a transport fare)
- `invites.js`: in Friendzy, open a real friend's chat and tap **🏠 Invite to my home** (pick a house if you have several: the one you live in, plus built houses that aren't rented or for sale). Your house opens as a shared floor (same machinery as the Party House) and `invites/{host_guest}` is written.
- The friend gets a floating Accept / Decline box wherever they are in the game (live listener, so it is instant, no polling). It shows how many map blocks away the house is and the fare. Accept: the phone checks the host is still inside, marks the invite accepted, charges the fare and walks the guest into the host's house. If the host has left, the invite runs out and nothing is charged.
- **Fare** = distance between the guest's home and the host's house on the world map x `perUnit`, at least `min`, times an economy factor (pricier in a boom, cheaper in a slump). It is booked as Transport in the Bank app and the money leaves the game, so it drains cash out of circulation. Tune it in `finance.json > fare` (`perUnit` and `min` in dollars, `ecoSwing` = how far the economy index moves the price).
- In someone else's house a guest can only relax (sofa, TV). Hugs, kisses and the other gestures work there like on the other floors. If the host walks out, guests are told and can leave when they like. The host's unanswered invites are withdrawn when they leave.
- Rules changed: new `invites` collection, and `presence` now also accepts `h_<hostUid>` floors. **Redeploy the rules:** `firebase deploy --only firestore:rules,hosting`
- Same trust model as the rest of the game: the fare is worked out on the guest's phone.

## Update: phone at home, house chat, no money in chats
- The 📱 button now works inside your own home too (it opens the phone over the room, like on the Party House floor).
- In an open house (one you invited friends to) the chat bar appears as soon as there is more than one person inside, and goes away again when you're alone.
- A friend's chat no longer has the send-money box. Money is still sent from the Bank app.

## Update: sliding notifications, no account numbers in chats
- Info messages inside a home, the University and the Party House ("Tap the floor to walk", "No classes today", the party entry fee, hug answers, warnings...) now come as a solid card that slides in from the left edge and slides away after a few seconds. Code: `inSay()` in `inside.js`, `#inToast` in `index.html`/`style.css`. The map still uses its own line because it carries buttons.
- A friend's chat no longer shows their account number. Friends swap account numbers themselves (your own is on the Friendzy 🙋 tab and in the Bank app).
