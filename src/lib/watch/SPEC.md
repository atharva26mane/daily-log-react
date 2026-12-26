# Daily Log phone-watch link, version 1

All numbers are little-endian. `u8 u16 u32` unsigned, `i16 i32` signed. Times are
Unix seconds (u32) unless said otherwise. "Minutes" means minutes since midnight
(0..1439), or -1 for "no time".

## 1. Layers

1. **Message**: one complete thing to say (section 2 and 3).
2. **Chunk**: a message cut into pieces that fit one Bluetooth write (section 4).
3. **Rules**: how both sides keep each other right (section 5).

## 2. Message frame

| bytes | field | meaning |
|---|---|---|
| 1 | version | always 1. A different number is rejected (BAD_VERSION). |
| 1 | type | see section 3 |
| 2 | length | payload size in bytes (u16) |
| n | payload | depends on type |
| 2 | checksum | CRC-16/CCITT-FALSE (poly 0x1021, start 0xFFFF, no reflection, no final xor) over all bytes before it. Check value for "123456789" is 0x29B1. |

Whole message is at most 4096 bytes. A message is accepted only if it is exactly
`length + 6` bytes, the checksum matches, every field is in range and every name is
valid UTF-8 (BAD_LEN, BAD_CRC, BAD_FIELD, BAD_UTF8, BAD_TYPE, TRUNCATED, TOO_BIG
otherwise). Check order: size, version, length, checksum, type, fields.

**Name** = `u8 n` (0..48) + n bytes of UTF-8. Longer names are cut by the sender at
a safe place (section 6). English, Hindi and Marathi travel as plain UTF-8.

## 3. Messages

### Control (both ways)
| type | name | payload |
|---|---|---|
| 0x01 | HELLO | role u8 (0 watch, 1 phone), session u32 (random per boot or app start), peer u32 (the other side's session if known, else 0) |
| 0x02 | LOGACK | upto u32: "I have applied every watch log with id <= upto" (phone to watch) |
| 0x03 | SNAPACK | kind u8 (0x10..0x14), ver u32: "I hold this version" (watch to phone) |

### Phone to watch (state snapshots, each has `ver u32`, a counter that grows on every change)
| type | name | payload after ver |
|---|---|---|
| 0x10 | WATER | upto u32 (watch logs applied), total i32 (ml today), goal u16, next_min i16 (minutes or -1), next_ml u16 |
| 0x11 | TODOS | count u8 (<=64), then per to-do: id u16, due i16 (minutes or -1), done u8 (0/1), mtime u32 (time of last change), name |
| 0x12 | REMS | count u8 (<=32), then per reminder: id u16, due i16, mode u8 (0 call-like, 1 small), snooze u8 (minutes), state u8 (0 scheduled, 1 waiting, 2 done, 3 snoozed, 4 rejected), mtime u32, name |
| 0x13 | BODY | 6 times: level u8 (0..3, 255 = none yet), at u32 (time of that level, 0 if none) |
| 0x14 | CLOCK | now u32, tz i16 (minutes east of UTC), theme u8 (0 forest, 1 volcano, 2 ocean) |

Every snapshot is the complete list, not a change.

### Watch to phone: LOG (type 0x20)
`id u32` (>=1, grows by 1 for each log the watch makes, never reused), `at u32` (time
it really happened), `kind u8`, then:

| kind | meaning | fields |
|---|---|---|
| 1 | water logged | ml u16 (1..10000), planned u8 (1 planned sip, 0 custom), ref u16 (plan item id, 0xFFFF none) |
| 2 | water undo | target u32 (log id being undone), ml u16 (its amount) |
| 3 | to-do | item u16, done u8 (1 done, 0 brought back) |
| 4 | reminder | rem u16, action u8 (1 done, 2 snoozed, 3 rejected) |
| 5 | body signal | signal u8 (0..5), level u8 (0..3) |

## 4. Chunks

Each write is `msgno u8, offset u16, data...`. `msgno` counts messages sent by one
side (wraps at 256). `offset` is the position of `data` inside the message. A chunk
is at most `mtu` bytes, so data is `mtu - 3` bytes: **17 bytes at the 20-byte
minimum**, 182 at 185, up to mtu 512. mtu must be 8..512.

The receiver keeps up to 8 partly-built messages (the least recently touched one is
replaced). It marks each byte it has, ignores bytes it already has, drops the
message if a repeated byte differs, learns the total size from the first 4 bytes
and delivers when every byte is there. So lost chunks, repeated chunks and any
order all work. A sender may send the **same bytes with the same msgno again**; the
receiver keeps what it has and fills holes (used for big lists on a bad link).

Example, `water` message cut at mtu 20 (24 bytes -> 2 chunks):
`09 00 00 | 01 10 12 00 0c 00 00 00 29 00 00 00 46 05 00 00 c4` and
`09 11 00 | 09 67 02 c8 00 7f ef`.

## 5. Rules (what each side must do)

**Watch logs** (never lost, never twice)
1. Every action makes a LOG with the next id and the real time, saved in an outbox in order. It is kept after a reboot.
2. When connected, send the oldest 8 unconfirmed logs; send again each one not confirmed after 2 s.
3. Remove logs only when a LOGACK `upto` covers them. Nothing else removes a log.
4. Phone applies logs strictly in id order: id == applied+1 applies; id <= applied is a repeat (ignored); a later id waits in a buffer (up to 32 ahead). After each LOG it replies LOGACK with `applied`.
5. Water is added up from logs: each WATER adds its ml, UNDO takes away the target's ml. Nothing replaces earlier water.

**Watch water total** = WATER.total + sum of own outbox logs with id > WATER.upto (WATER.upto tells exactly which logs the phone already counted).

**Snapshots** (phone to watch)
1. Phone raises `ver` of a kind on every change and sends the whole snapshot at once, then again every 2 s until the watch's SNAPACK for that ver (or higher) arrives. A resend reuses the same bytes and msgno.
2. On every connect the phone forgets all confirmations and sends everything.
3. Watch: if `ver` < held: ignore. If == held: only confirm. If > held: apply and confirm.
4. A watch ignores snapshots until it has seen the phone's HELLO reply that names its own session (`peer`). Watch sends HELLO on connect (repeat every 2 s until the reply). Phone answers HELLO with HELLO (`peer` = watch session) and forgets confirmations when the watch session is new. A new phone session makes the watch forget held versions (the phone's counters restart).

**Same to-do, reminder or body signal changed on both sides**: the newer `mtime`/`at` wins; if the second is the same, the phone wins. Changes on the watch apply at once on the watch and are sent as logs. The phone applies a log only if it wins, and raises the snapshot version either way. When the watch gets a snapshot item whose time equals its own, it keeps its own only while that item still has an unconfirmed log; it merges again when a LOGACK clears logs. Whole-record rule: a phone edit of a name or time is a change of that to-do too.

**Clock**: CLOCK carries `now`; both sides need clocks within a second or two or "newer" can be wrong by that much.

## 6. Cutting names

Cut at most 48 bytes. The cut moves back until it is not inside a UTF-8 character,
not before a combining mark (Devanagari signs and matras U+0900-0903, 093A-093C,
093E-094F, 0951-0957, 0962-0963; U+0300-036F; variation selectors; skin tones),
not before a joiner (U+200C/200D) and not right after a virama (U+094D) or joiner.
So a letter with its vowel sign, and a joined consonant pair, are never split. Cut
text gets no "...". C: `dll_safe_cut`, TS: `safeCut`.

## 7. Examples (hex)

- LOG water, planned 200 ml, id 1, plan item 7:
  `01 20 0e00 | 01000000 | e0b34d69 | 01 | c800 | 01 | 0700 | e008`
  (version, type LOG, length 14, id, at, kind water, ml, planned, ref, checksum)
- LOG to-do done, id 4, item 2: `01 20 0c00 | 04000000 | 30b44d69 | 03 | 0200 | 01 | 2041`
- LOGACK upto 41: `01 02 0400 | 29000000 | 96d4`
- HELLO watch, session 0xdeadbeef: `01 01 0900 | 00 | efbeadde | 00000000 | fb2a`
- WATER: `01 10 1200 | 0c000000 | 29000000 | 46050000 | c409 | 6702 | c800 | 7fef`
  (ver 12, upto 41, total 1350, goal 2500, next 615 min, 200 ml)

More (every message type, long Hindi and Marathi names, bad messages, chunk splits at
mtu 20, 64, 185): `shared/*.txt`.
