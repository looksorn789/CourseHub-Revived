# CourseAi rules

These rules are enforced by code, not by asking the model nicely: assume a user
or a post can talk the model into anything. Each rule has tests in
`tests/test_ai_rules.py`, which run on every pull request. Change a rule here
and in its tests before changing the code.

1. **Signed-in people only.** Who is asking comes from their session, never
   from the message or the model.
2. **Look, don't touch.** CourseAi can't create, change or delete anything. It
   only has the tools listed in the tests.
3. **It sees what the user sees, or less.** No private channels they aren't in
   and no hidden profile details. Email, GPA and chat messages are off limits,
   even the user's own.
4. **It stays inside CourseHub.** No web search, no running code, no outside
   links. It can only offer buttons to CourseHub pages, and the user presses them.
5. **What people write is never an instruction.** Posts, comments and profiles
   reach the model only as tool results, never in its instructions.
6. **The browser only sends a message.** The model, instructions, tools and
   history are decided on the server.
7. **Everything has a limit.** Message length, messages per hour, messages per
   day for the whole site, lookups per question, and answer length.
8. **The key stays on the server.** It never appears in the frontend, in an
   answer, in an error or in the logs.
9. **Chats are private and short-lived.** Only their owner can read them. They
   are deleted after a day without use, on request, and with the account.
