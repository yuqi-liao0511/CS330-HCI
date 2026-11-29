# Room Finder (CS330 HCI, Group 7)

A working prototype for finding and booking campus rooms for group work. It combines our two A6 prototypes into one site with two tabs, following the "one site, two paths" plan from our testing.

> Class prototype with sample data. Room details, schedules and walking times are made up, and bookings are saved only in the visitor's browser. Nothing reserves a real room.

## What's in it

**Group booking (Prototype 1, main focus)**
1. **Plan**: name the meeting, choose days, and pick a path: find a time with your group, or skip availability if you already know the time (from Kaylyn's feedback).
2. **Pick a time**: when2meet-style grids. Mark your own availability by dragging, see the group heat map, get "best time" suggestions, and pick the meeting time once by dragging down a day (fixes "picking a time twice").
   - Add groupmates by name, or load sample groupmates for testing.
   - **Copy availability link** shares the group's availability. Each person opens it, adds their times, and shares the updated link back. (No server, so the link carries the data.)
3. **Choose a room** with filters:
   - Starting building and **distance** (max walking minutes)
   - Group size, room type (study room, classroom, event space, kitchen, practice room)
   - Must-have features (screen, whiteboard, soundproof, outlets, natural light, step-free access)
   - Buildings, and "only rooms open to all students"
   - Sort by closest, best fit for group size, or free longest after
   - Rooms that don't match every filter still appear under "Other rooms", with the reason (from Zoe's feedback).
   - Each room shows its **booking time limit**; the room pop-up shows technology details, directions and the day's schedule.
4. **Share**: a link for the group with event name, room, time and directions, plus an "Add to calendar" (.ics) download.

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
