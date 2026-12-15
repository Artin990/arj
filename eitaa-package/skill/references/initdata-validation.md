# initData validation, sessions & messaging

## The algorithm (official, 6 steps)

1. Split `initData` into `key=value` pairs; remove and keep `hash`.
2. Sort the remaining pairs alphabetically.
3. Join them with `\n` → `data_check_string`.
4. `secret_key = HMAC-SHA256(key="WebAppData", msg=<app token>)`
5. `calc = hex(HMAC-SHA256(key=secret_key, msg=data_check_string))`
6. `calc == hash` → trusted.

## The argument-order ambiguity (no doc warns about this)

The docs describe step 4 as "apply HMAC-SHA256 with the key `WebAppData` on your app token"
and write `HMAC-SHA256("WebAppData", token)`. Every Telegram-derived library does the
reverse (`HMAC(key=token, msg="WebAppData")`). The doc's sample token is masked
(`5768337691:***`), so it cannot be verified offline.

Also ambiguous: whether the signed string uses decoded values (`user={"id":1,...}`) or the
raw percent-encoded values. Telegram signs decoded values; some older clients differ.

**Do not pick one — detect.** Compute all candidates once, log which matched, then reuse it:
variant = [decoded|raw] × [doc order|telegram order]. Cache the winner per deployment and the
`variant` field in your log line is the most valuable diagnostic you will ever have here.

## Node / TypeScript

See `templates/validate-initdata.ts` for the full, defensive implementation. Core shape:

```ts
const secret = mode === 'doc'
  ? crypto.createHmac('sha256', 'WebAppData').update(token).digest()
  : crypto.createHmac('sha256', token).update('WebAppData').digest();
const calc = crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex');
```

Compare with `crypto.timingSafeEqual` on equal-length buffers, never `===`.

## Python

```python
import hmac, hashlib
from urllib.parse import parse_qsl

def validate(init_data: str, token: str, max_age: int = 3600) -> dict:
    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received = pairs.pop("hash", None)
    if not received:
        raise ValueError("missing hash")
    check = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    for mode in ("doc", "tg"):
        secret = (hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
                  if mode == "doc" else
                  hmac.new(token.encode(), b"WebAppData", hashlib.sha256).digest())
        calc = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
        if hmac.compare_digest(calc, received):
            return {"ok": True, "variant": mode, **pairs}
    return {"ok": False, "variant": None}
```

PHP: `hash_hmac('sha256', $token, 'WebAppData', true)` — note PHP's signature is
`(algo, data, key)`, which is the reverse of the naming above. Then
`hash_hmac('sha256', $check, $secret)`.

## Session design (recommended)

1. Client reads `window.Eitaa.WebApp.initData` and POSTs it once to `/auth/eitaa`.
2. Server validates; checks `auth_date` (≤1h), optionally pins `device_id` to the session.
3. Server returns **your own** JWT (httpOnly cookie or Bearer) with `sub = user.id`.
4. Never treat `initData` as a long-lived credential — it is a one-shot at open time.
5. Log failed validations with a hashed token prefix; never log the raw token.

## Optional authenticity service

```
POST https://eitaayar.ir/api/app/verify
{ "token": "<app token>", "hash": "<hash>", "ip": "<user ip>" }  → { "ok": true }
```

- `ok:true` only if the request was created **< 60s ago**, and **only once**.
- 20 req/s cap; excess IPs are temporarily blocked. Free, but abuse-terminated.
- "Not mandatory" — it cannot replace your own HMAC validation.

## Messaging the user (the only push you have)

```
POST https://eitaayar.ir/api/app/sendMessage
{ "token": "<app token>", "chat_id": <eitaa user id>, "text": "سلام\n**تست**" }
→ { "ok": true, "result": "success" }
```

- Requires `allows_write_to_pm` — granted when the user presses the start button or opens a
  direct link.
- **Message credit**: each app gets a daily quota proportional to user engagement, one credit
  per message. Handle `ok:false` (no retry storms, no quota burn).
- Markdown supported: `**bold**`, `__italic__`, `` `code` ``, fenced blocks, `[text](url)`,
  and `\` to escape markers.
- There is no real push notification — this is the substitute, and it is where the
  "value to the Eitaa ecosystem" scoring criterion is actually earned.

## Welcome message on first open

Mandatory for the app to appear under the «برنامک‌ها» tab. Wire it to the first successful
`/auth` for a user id: `if (!user.welcomedAt) sendWelcome()` — store the flag server-side so a
quota failure retries on the next open instead of on every open.
