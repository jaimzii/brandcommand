# Scheduling path

The SPA cannot reach the worker host over the private network. Scheduling always goes:

```
Browser → Supabase Edge Function `schedule-item`
       → social-scheduler HTTP API on the worker host
```

Publish confirmation:

```
social-scheduler → Edge Function `scheduler-callback`
                → service role sets status=Posted (or rolls back to Ready on failure)
```

Secrets (function env): `SCHEDULER_URL`, `SCHEDULER_TOKEN`, `SCHEDULER_WEBHOOK_SECRET`.

Platform targets are chosen **at schedule time** (Buffer-style), stored on
`content_items.platforms`.
