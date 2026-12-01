# Room Finder (CS330 HCI, Group 7)

A working prototype for finding and booking campus rooms for group work. It combines our two A6 prototypes into one site with two tabs, following the "one site, two paths" plan from our testing.

> Class prototype with sample data. Room details, schedules and walking times are made up, and bookings are saved only in the visitor's browser. Nothing reserves a real room.

## What's in it

**Group booking (Prototype 1, main focus)**
Based on the Nov 11 sketch.
1. **Group Booking**: a Monday–Sunday week grid (8 AM–9 PM) with layered availability, like when2meet. Each available person adds an equal layer of green, so solid green means everyone is free. If you're the only member, every time counts as available (1/1), so you can skip filling out your availability and go straight to highlighting a time.
   - Group member avatars, with **+** to invite someone: enter their email and a message, then **Send** (opens your email app with an invite link) or **Copy invite link**. The same pop-up lists the group, lets you remove people, and can add sample groupmates for testing. It also sets the **booker**: one person who books the room for the group. Only the booker can confirm a booking, but anyone can change who it is (the booker has an orange ring around their avatar).
   - Room filter chips (for example **TV** and **+3** = seats 3 or more), with **+** to open a searchable list of seat counts, features, room types and buildings. Click a chip to remove it.
   - **Drag down a day to highlight a time** (a single click highlights one hour). A pop-up then shows who's free for the whole time and the rooms that are open and match your filters, plus "Other available rooms" with the reason they don't match (from Zoe's feedback). Works even with no availability marked, for people who already know their time (from Kaylyn's feedback). ✕ or Esc clears the highlight.
2. **Fill out your availability**: toggled with the button at the top right. Below it, **Reset** (after a confirmation) clears the group, everyone's availability and filters to start over; bookings are kept. Drag to mark when you're free. When opened from an invite link, it says who invited you. **Copy link to share your times** sends your updated availability back to the group (no server, so the link carries the data).
3. **Confirm your booking**: clicking a room in the pop-up opens a confirmation page with the room's details (features, booking time limit, who can book, technology, directions), the time, who's available, and an event name. **Confirm booking** shows a thank-you pop-up with a link for the group and **Add to calendar** (.ics), and resets the Group Booking page: the group, everyone's availability, filters and the highlight are cleared so the next booking starts fresh (the booking itself stays in My bookings).

**Quick find (Prototype 2)**
- Rooms open right now, closest first, with "free until" times and walking minutes.
- Size and feature filters; the map is a pop-up instead of always on screen (from Cai's and Zoe O.'s feedback).
- Room pop-up with the schedule, previous/next day buttons, and drag-to-select booking.

**My bookings**
- Now / Upcoming / Past bookings.
- Check in when you arrive. The grace period scales with booking length (10–30 minutes; from Zoe's feedback). Missed check-ins release the room.
- Extend by 30 minutes (if the room is free and under its limit), leave early (frees the room), cancel, share, add to calendar.
- "Demo: skip to start time" moves the prototype's clock so testers can try check-in without waiting.

## Run it locally

The site uses JavaScript modules, so open it through a local server rather than double-clicking `index.html`:

```bash
cd CS330-HCI
python -m http.server 8000
```

Then open http://localhost:8000. (VS Code's Live Server extension also works.)

## Publish it with a public link (GitHub Pages)

1. Commit and push the files to GitHub:
   ```bash
   git add .
   git commit -m "Add Room Finder prototype"
   git push
   ```
2. On GitHub, open the repo → **Settings** → **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
4. After a minute or two the site is live at `https://<your-username>.github.io/CS330-HCI/`.

## Files

```
index.html        page shell and tabs
css/styles.css    all styles
js/app.js         tab routing, invite links
js/data.js        sample buildings, rooms and schedules (edit here to change rooms)
js/store.js       saved bookings and drafts (browser localStorage)
js/util.js        time helpers, pop-ups, sharing, calendar export
js/roomview.js    room pop-up with schedule and booking
js/group.js       Group booking tab (Prototype 1)
js/quick.js       Quick find tab (Prototype 2)
js/mine.js        My bookings (check in, extend, leave early)
```

## Ideas for the next version
- A small backend (for example Firebase) so group availability syncs automatically instead of passing links.
- Real room data from the library and building booking systems.
- Week view vs next-day button, and QR vs button check-in, are still open questions from testing.
