# CourseAi rules

These rules are enforced by code, not by asking the model nicely: assume a user
or a post can talk the model into anything. Each rule has tests in
`tests/test_ai_rules.py`, which run on every pull request. Change a rule here
and in its tests before changing the code.

1. **Signed-in people only.** Who is asking comes from their session, never
   from the message or the model.
2. **Look, don't touch.** CourseAi can't create, change or delete anything. It
   only has the tools listed in the tests.
3. **It sees what the user sees, or less.** No private channels they aren't in,
   no hidden profile details and nobody they blocked or who blocked them. Email, GPA and chat messages are off limits,
   even the user's own.
4. **It stays inside CourseHub.** No web search, no running code, no outside
   links. It can only offer buttons to CourseHub pages, and the user presses them.
5. **What people write is never an instruction.** Posts, comments and profiles
   reach the model only as tool results, never in its instructions.
6. **The browser only sends a message, and which of your chats it belongs to.**
   The server checks that the chat is yours and loads what was said itself. The
   model, instructions and tools are decided on the server.
7. **Everything has a limit.** Message length, messages per hour, messages per
   day for the whole site, lookups per question, and answer length.
8. **The key stays on the server.** It never appears in the frontend, in an
   answer, in an error or in the logs.
9. **Chats are private and don't stay forever.** Only their owner can list, open,
   continue or delete them. They are deleted after 30 days without use, on
   request (one or all), and with the account. We keep at most 30 per person.
10. **"Show me" is a practice run.** CourseAi can only pick a guide by name. The
    steps are written by us in `frontend/src/data/guides.json`; they never press a
    button that saves, sends or deletes. While a guide runs, the app also blocks
    every request that would change something. It ends at once, and the cursor and
    captions disappear, when the user clicks elsewhere, presses Esc, goes back or
    switches to another browser tab. It never carries on by itself. When it ends,
    the page stays as it is, so the user can change the example text and finish.
    There are no guides for anything sensitive: signing in, passwords, email, GPA,
    deleting an account or a channel, or opening someone's conversation.
    Lesson mode is a list of these same guides, so all of this holds there too.
    Lessons don't ask the AI anything and keep working without credits.
11. **The microphone is the user's.** It's off until they turn it on, they can
    mute it at any time, and it mutes itself when they're quiet for a minute.
    Switching to another browser tab ends the voice chat. The browser turns speech into text; CourseHub only ever
    receives the text, as a normal message that follows all the rules above.
12. **Every account has a credit limit.** $1 in total (`AI_CREDIT_PER_USER`),
    counted from what each request really cost. When it's used up, the page is
    greyed out and the server refuses questions. "Send Inquiry" emails us, at
    most once a day per person, and sends nothing that came from the browser.

## When you change the UI

The cursor finds things by their `data-guide="..."` name, never by their text,
color or position. Restyling, moving or renaming a button needs no extra work as
long as it keeps its `data-guide`. Otherwise, in the same pull request:

1. **Replaced or rebuilt a control?** Move its `data-guide` to the new one.
2. **Changed the steps** (a new form page, a different order, a removed button)?
   Update `frontend/src/data/guides.json`, both the targets and what CourseAi
   says, and copy it to `backend/ai/guides.json`. CourseAi reads that file too,
   so its written answers follow the same change.
3. **Does the button save, send or delete something?** Add it to `neverPress`.
   A guide may only point at it.
4. **New feature?** Add a guide with a new name, and its name to the list of
   buttons in `test_guides_never_press_a_button_that_saves` if it presses any.
5. **Changed how something works?** Update the Help Center, `faq.json` (two
   copies as well).
6. Run the tests, then press Show me once on a wide and a narrow screen.

The tests fail when a guide points at something that no longer exists, when the
copies differ, or when a guide would press a button that saves. They can't tell
whether the words still fit, so read those. If something is missed anyway, the
guide stops with a message instead of pressing the wrong thing.
