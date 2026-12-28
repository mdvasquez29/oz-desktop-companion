# Manual review on macOS

Use only made-up examples. Quit Oz between modes. Keep the original companion closed during the demo to avoid visually confusing windows.

- [ ] Start Demo. Verify the bar says Demo, the character is blue and the menu-bar icon shows/hides the windows. Check both the bar drag handle and creature drag. Quit and reopen.
- [ ] Ask “What's my name?” → Alex. “Brief me” → fictional calendar and inbox plus actual due demo tasks. Try “Create a calendar event” → disabled. No browser sign-in.
- [ ] Enter “Oz dance”, “Oz be angry”, “Oz hug”. Observe temporary movement and restoration. Try “Oz sleep”, wait, then “Oz wake up”. Reset the reply and watch idle float and travel. Toggle wandering off. Expand and scroll a long reply.
- [ ] Add a task, schedule it for today, complete it, inspect More → Completed. Create a note, edit, save, reopen, then delete only that test note.
- [ ] “Remember that the kiosk is purple” → “What do you remember about the kiosk?” Teach “If I say opening night, say Welcome”. Try “opening night”. Relaunch and verify both persist.
- [ ] “Remind me in one minute to check the proof”. Check Reminders, put Oz to sleep, keep the app running and allow an extra 15 seconds for polling. Look for the in-app reminder and verify it does not repeat. Native notifications are Local-only and depend on OS permission.
- [ ] In Demo, /gemini hello and /local hello must both say offline. No simulated AI should pass as a live response.
- [ ] Quit. Run npm start from the project folder. First Local launch should have no Alex profile, demo tasks or notes. Add a fictional local task, quit, relaunch Demo and verify it is absent.
- [ ] Before publishing: check the file manifest, artwork terms, licenses, Git author email, screenshots, dependency advisories, and the test commands in the README. Do not upload the Desktop folder or a packaged build. Never bypass an OS warning for a demo.
