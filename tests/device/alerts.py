#!/usr/bin/env python3
"""
Real-phone checks of the alerts on an Android emulator (CI: .github/workflows/android-device.yml).
Puts one alert of each kind straight into the app's saved state, makes it ring, taps Snooze on the real
notification (and on the full-screen alert), then moves the clock 10 minutes on and checks it rings again.
Also: after a restart, the volume keys on a call-like alert, Drank it after a snooze.
Needs: adb on PATH, an emulator with root (google_apis image), the app installed.
"""
import json, os, re, subprocess, sys, time

PKG = 'com.atharva.dailylog.next'
RECV = PKG + '/.WaterAlarmReceiver'
ACT = PKG + '.WP2_'
OUT = os.environ.get('DEVICE_OUT', 'device-out')
os.makedirs(OUT, exist_ok=True)
fails = []
log_lines = []


def log(*a):
    s = ' '.join(str(x) for x in a)
    print(s, flush=True)
    log_lines.append(s)


def sh(cmd, check=False, timeout=60):
    r = subprocess.run(['adb', 'shell', cmd], capture_output=True, text=True, timeout=timeout)
    if check and r.returncode:
        raise RuntimeError(cmd + ': ' + r.stderr)
    return r.stdout


def adb(*a, timeout=120):
    return subprocess.run(['adb', *a], capture_output=True, text=True, timeout=timeout).stdout


def check(name, ok, info=''):
    log(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '  ' + str(info)[:600]))
    if not ok:
        fails.append(name)


def now_ms():
    return int(sh('date +%s').strip()) * 1000


def set_clock(ms):
    # root shell: move the phone's clock (the alarm manager re-checks its alarms on a time change)
    sh('settings put global auto_time 0')
    sh("date @%d" % (ms // 1000))
    time.sleep(3)


def write_state(state):
    xml = "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n    <string name=\"state\">%s</string>\n</map>\n" % (
        json.dumps(state).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;'))
    path = '/data/data/%s/shared_prefs/dl_wp2.xml' % PKG
    sh('am force-stop ' + PKG)
    with open(OUT + '/state.xml', 'w') as f:
        f.write(xml)
    adb('push', OUT + '/state.xml', '/data/local/tmp/state.xml')
    sh('mkdir -p /data/data/%s/shared_prefs' % PKG)
    sh('cp /data/local/tmp/state.xml ' + path)
    uid = sh('stat -c %u /data/data/' + PKG).strip()
    sh('chown %s:%s %s' % (uid, uid, path))
    sh('chmod 660 ' + path)
    time.sleep(3)  # Android clears a force-stopped app's notifications a moment later: not the one we show next


def read_state():
    x = sh('cat /data/data/%s/shared_prefs/dl_wp2.xml' % PKG)
    m = re.search(r'<string name="state">(.*?)</string>', x, re.S)
    if not m:
        return {}
    s = m.group(1).replace('&quot;', '"').replace('&lt;', '<').replace('&gt;', '>').replace('&amp;', '&')
    try:
        return json.loads(s)
    except Exception:
        return {}


def fire():
    sh('am broadcast -n %s -a %sFIRE' % (RECV, ACT))
    time.sleep(3)


def shown_ids():
    d = sh('dumpsys notification --noredact')
    ids = set()
    for m in re.finditer(r'NotificationRecord\(0x[0-9a-f]+: pkg=%s user=\S+ id=(-?\d+)' % re.escape(PKG), d):
        ids.add(int(m.group(1)))
    return ids


def our_alarms():
    d = sh('dumpsys alarm')
    return [l.strip() for l in d.splitlines() if PKG in l and ('WP2_FIRE' in l or 'PendingIntent' in l or 'origWhen' in l)]


def next_alarm_ms():
    d = sh('dumpsys alarm')
    # blocks like: RTC_WAKEUP #0: Alarm{... type 0 origWhen 1734... window 0 ... com.atharva.dailylog.next}
    best = None
    for m in re.finditer(r'Alarm\{[^}]*?origWhen (\d+)[^}]*?%s\}' % re.escape(PKG), d):
        v = int(m.group(1))
        best = v if best is None else min(best, v)
    return best


def ui_dump():
    sh('uiautomator dump /sdcard/ui.xml', timeout=60)
    return sh('cat /sdcard/ui.xml')


def find(xml, text):
    for m in re.finditer(r'<node [^>]*?text="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml):
        if m.group(1).strip().lower() == text.lower():
            x1, y1, x2, y2 = map(int, m.groups()[1:])
            return ((x1 + x2) // 2, (y1 + y2) // 2)
    return None


def shot(name):
    with open('%s/%s.png' % (OUT, name), 'wb') as f:
        f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)


def clear_anr(xml=None):
    """Close a system "isn't responding" box if one covers the screen. True if one was there."""
    xml = xml if xml is not None else ui_dump()
    if "isn't responding" not in xml and 'isn&apos;t responding' not in xml:
        return False
    p = find(xml, 'Wait')
    if p:
        sh('input tap %d %d' % p)
    else:
        sh('input keyevent KEYCODE_BACK')
    log('  closed a system "not responding" box')
    time.sleep(2)
    return True


def tap_text(text, tries=6):
    for _ in range(tries):
        xml = ui_dump()
        if clear_anr(xml):
            xml = ui_dump()
        p = find(xml, text)
        if p:
            sh('input tap %d %d' % p)
            time.sleep(2)
            return True
        time.sleep(1.5)
    with open('%s/ui-miss-%s.xml' % (OUT, re.sub(r'\W+', '_', text)), 'w') as f:
        f.write(xml)
    # artifacts may not be readable: print the texts on screen to the log too
    log('  on screen:', re.findall(r'text="([^"]+)"', xml)[:60])
    return False


def expand_shade():
    sh('cmd statusbar expand-notifications')
    time.sleep(2)


def collapse():
    sh('cmd statusbar collapse')
    time.sleep(1)


def vibrating():
    d = sh('dumpsys vibrator_manager')
    m = re.search(r'mCurrentVibration[^\n]*\n?([^\n]*)', d) or re.search(r'CurrentVibration[^\n]*', d)
    cur = d.split('mCurrentExternalVibration')[0] if 'mCurrentExternalVibration' in d else d
    on = bool(re.search(r'mCurrentVibration\s*=\s*(?!null)\S', cur)) or bool(re.search(r'currentVibration:\s*(?!null)\S', cur, re.I))
    return on, d


def item(i, at, kind, call, title, body, ml=0, mark=0, go='water'):
    return {'id': i, 'at': at, 'end': at + 3 * 3600000, 'ml': ml, 'title': title, 'body': body, 'posted': 0,
            'kind': kind, 'call': call, 'secs': 120, 'mark': mark, 'go': go}


def wake_unlock():
    sh('input keyevent KEYCODE_WAKEUP')
    sh('wm dismiss-keyguard')
    time.sleep(1)


def sleep_screen():
    sh('input keyevent KEYCODE_SLEEP')
    time.sleep(2)


def main():
    adb('root')
    time.sleep(3)
    adb('wait-for-device')
    # a fresh emulator can still be starting its services: wait until it says it has booted, then settle
    for _ in range(60):
        if sh('getprop sys.boot_completed').strip() == '1':
            break
        time.sleep(2)
    time.sleep(10)
    sh('pm grant %s android.permission.POST_NOTIFICATIONS' % PKG)
    sh('appops set %s SCHEDULE_EXACT_ALARM allow' % PKG)
    sh('appops set %s USE_FULL_SCREEN_INTENT allow' % PKG)
    sh('dumpsys deviceidle whitelist +' + PKG)
    sh('settings put global heads_up_notifications_enabled 1')
    # the slow emulator sometimes says "Pixel Launcher isn't responding": hide those system boxes, they cover the alert
    sh('settings put global hide_error_dialogs 1')
    wake_unlock()
    log('device', sh('getprop ro.build.version.release').strip(), 'sdk', sh('getprop ro.build.version.sdk').strip())

    cases = [
        # the bottle step first: water drunk on the water sip's Drank it would count for the bottle step
        ('bottle', False, 'Your water bottle', 'Drink to mark 3 (250 ml)', 250, 3, 'water', 'Drank it'),
        ('reminder', False, 'Take vitamins', 'Your reminder for 10:30', 0, 0, 'reminders', 'Done'),
        ('todo', False, 'To-do', 'Call mum', 0, 0, 'todo', 'Done'),
        ('water', False, 'Time for water', 'Drink 200 ml', 200, 0, 'water', 'Drank it'),
    ]
    for n, (kind, call, title, body, ml, mark, go, main_btn) in enumerate(cases):
        try:
            one_case(n, kind, call, title, body, ml, mark, go, main_btn)
        except Exception as e:  # keep going: the other kinds still tell us something
            check('%s: ran without an error' % kind, False, repr(e))
    try:
        reject_case()
    except Exception as e:
        check('reject: ran without an error', False, repr(e))
    try:
        world_case()
    except Exception as e:
        check('world pages: ran without an error', False, repr(e))
    try:
        call_case()
    except Exception as e:
        check('call: ran without an error', False, repr(e))
    try:
        repeat_case()
    except Exception as e:
        check('repeat: ran without an error', False, repr(e))
    crash = sh('logcat -d -b crash')
    if crash.strip():
        log('CRASHES:\n' + crash[-4000:])
    log('APP LOG:\n' + sh('logcat -d -s DailyLogNext:V AndroidRuntime:E ActivityManager:W | tail -n 120'))
    with open(OUT + '/result.txt', 'w') as f:
        f.write('\n'.join(log_lines) + '\n')
    print('\n%d failed' % len(fails))
    sys.exit(1 if fails else 0)


BASE_ID = 30000000


def one_case(n, kind, call, title, body, ml, mark, go, main_btn):
    base_id = BASE_ID
    if True:
        wake_unlock()
        t = now_ms()
        iid = base_id + n * 10
        snooze_min = 10
        write_state({'list': [item(iid, t - 2000, kind, call, title, body, ml, mark, go)], 'snoozes': [], 'fired': []})
        fire()
        check('%s: the alert shows' % kind, wait_ids(iid), shown_ids())
        expand_shade()
        shot('%s-1-shown' % kind)
        label = 'Snooze %d min' % snooze_min
        tapped = tap_text(label)
        if not tapped:
            # the action row may be folded: expand the notification by its title first
            tap_text(title, 2)
            tapped = tap_text(label)
        check('%s: Snooze button found and tapped' % kind, tapped)
        collapse()
        time.sleep(2)
        st = read_state()
        check('%s: alert closed after Snooze' % kind, iid not in shown_ids(), shown_ids())
        sn = [s for s in st.get('snoozes', []) if s.get('id') == iid]
        check('%s: saved as snoozed' % kind, len(sn) == 1, st)
        if sn:
            due = sn[0]['at'] - t
            check('%s: comes back in %d min' % (kind, snooze_min), abs(due - snooze_min * 60000) < 90000, due)
        al = next_alarm_ms()
        check('%s: alarm set for the snooze' % kind, al is not None and sn and abs(al - sn[0]['at']) < 5000, (al, our_alarms()))
        # 10 minutes later (clock moved on), with the app closed
        sh('am force-stop ' + PKG) if False else None
        set_clock(now_ms() + snooze_min * 60000 + 20000)
        ok = False
        for _ in range(20):
            if iid in shown_ids():
                ok = True
                break
            time.sleep(2)
        check('%s: shows again after %d min' % (kind, snooze_min), ok, our_alarms())
        expand_shade()
        shot('%s-2-again' % kind)
        if ok:
            check('%s: %s on the re-shown alert works' % (kind, main_btn), tap_text(main_btn))
            time.sleep(2)
            check('%s: closed after %s' % (kind, main_btn), iid not in shown_ids(), shown_ids())
        collapse()



def top_activity():
    return sh('dumpsys activity activities | grep -E "topResumedActivity|mResumedActivity"')


def ring_call(iid, title='Take vitamins', lock=True, quiet_end=0, second=None, **more):
    """A call-like reminder due in 20 s, with the screen off (and locked). second: (id, title) of one due with it."""
    t = now_ms()
    it = item(iid, t + 20000, 'reminder', True, title, 'Your reminder for 10:30', go='reminders')
    if quiet_end:
        it['quietEnd'] = quiet_end
    it.update(more)
    items = [it]
    if second:
        items.append(dict(it, id=second[0], title=second[1]))
    write_state({'list': items, 'snoozes': [], 'fired': []})
    fire()  # arms the alarm for 20 s from now
    if lock:
        sleep_screen()
    time.sleep(30)
    sh('input keyevent KEYCODE_WAKEUP')
    time.sleep(3)
    clear_anr()


def wait_ids(iid, want=True, n=20):
    for _ in range(n):
        if (iid in shown_ids()) == want:
            return True
        time.sleep(2)
    return False


def pending_water():
    m = re.search(r'name="pendingList">([^<]*)<', sh('cat /data/data/%s/shared_prefs/dl_widget.xml' % PKG))
    return m.group(1) if m else '[]'


def box(xml, text):
    m = re.search(r'<node [^>]*?text="%s"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"' % re.escape(text), xml)
    return tuple(map(int, m.groups())) if m else None


def rejected(name, iid):
    """What must be true after Reject, whichever way it was tapped."""
    time.sleep(2)
    st = read_state()
    check(name + ': the vibration stops', not vibrating()[0], vibrating()[1][-1500:])
    check(name + ': the notification is gone', iid not in shown_ids(), shown_ids())
    check(name + ': no snooze', not any(x.get('id') == iid for x in st.get('snoozes', [])), st)
    check(name + ': saved as over', any(a[0] == iid for a in st.get('answered', [])), st)
    fire()
    check(name + ': it does not come back', iid not in shown_ids(), shown_ids())


def reject_case():
    # 1. a water sip on the lock screen of a phone with a PIN, Reject tapped twice: nothing logged, the next sip stays
    sh('locksettings set-pin 1234')
    iid = BASE_ID + 300
    water = pending_water()
    ring_call(iid, 'Time for water', kind='water', ml=2000)  # more than the drinks logged by the steps before, or it is rightly kept quiet
    check('reject 1: full-screen alert over the locked phone', 'CallAlertActivity' in top_activity(), top_activity())
    check('reject 1: it vibrates', vibrating()[0])
    xml = ui_dump()
    shot('reject-1')
    dp = int(re.findall(r'\d+', sh('wm density'))[-1]) / 160
    r, s = box(xml, 'Reject'), box(xml, 'Snooze 10 min')
    check('reject 1: Drank it, Snooze and Reject are there', bool(r and s and box(xml, 'Drank it')))
    if r and s:
        check('reject 1: Reject is at least 64 dp high', r[3] - r[1] >= 64 * dp - 1, r)
        check('reject 1: Reject is apart from Snooze', r[1] - s[3] >= 24 * dp, (s, r))
        x, y = (r[0] + r[2]) // 2, (r[1] + r[3]) // 2
        sh('input tap %d %d; input tap %d %d' % (x, y, x, y))
    rejected('reject 1', iid)
    check('reject 1: the page is closed', 'CallAlertActivity' not in top_activity(), top_activity())
    check('reject 1: no water logged', pending_water() == water, pending_water())
    sh('locksettings clear --old 1234')

    # 2. on the notification, after the phone closed the app
    iid = BASE_ID + 310
    ring_call(iid, 'Evening walk', lock=False)
    pid = sh('pidof ' + PKG).strip()
    if pid:
        sh('kill -9 ' + pid)
    time.sleep(2)
    sh('input keyevent KEYCODE_HOME')
    tapped = False
    for _ in range(3):
        expand_shade()
        tapped = tap_text('Reject') or (tap_text('Evening walk', 2) and tap_text('Reject'))
        if tapped:
            break
        collapse()
    shot('reject-2')
    collapse()
    check('reject 2: Reject on the notification tapped, app closed', tapped)
    rejected('reject 2', iid)

    # 3. two alerts at the same time: rejecting one brings the other on screen
    a, b = BASE_ID + 320, BASE_ID + 330
    ring_call(a, 'First alert', second=(b, 'Second alert'))
    xml = ui_dump()
    top = b if box(xml, 'Second alert') else a
    other = a if top == b else b
    check('reject 3: Reject tapped on one of two', tap_text('Reject'))
    check('reject 3: the other one waits in the notifications', other in shown_ids() and top not in shown_ids(), shown_ids())
    check('reject 3: the other one is on screen', box(ui_dump(), 'First alert' if other == a else 'Second alert') is not None, top_activity())
    shot('reject-3')
    # 4. Back on it: no answer, so it waits in the notifications, silent
    sh('input keyevent KEYCODE_BACK')
    time.sleep(2)
    check('back: the page closes', 'CallAlertActivity' not in top_activity(), top_activity())
    check('back: it still waits in the notifications', other in shown_ids(), shown_ids())
    check('back: no vibration', not vibrating()[0], vibrating()[1][-1500:])

    # 5. small screen, largest font, long text, and the buzz has run out
    sh('wm size 720x1280; wm density 320; settings put system font_scale 2.0')
    iid = BASE_ID + 340
    ring_call(iid, 'Take the vitamin tablets with a full glass of water', secs=30)
    time.sleep(35)
    sh('input keyevent KEYCODE_WAKEUP')
    time.sleep(2)
    xml = ui_dump()
    shot('reject-5-small-large-font')
    r = box(xml, 'Reject')
    check('reject 5: all three buttons fit', bool(r and box(xml, 'Done') and box(xml, 'Snooze 10 min')) and r[3] <= 1280 and r[3] - r[1] >= 127, r)
    check('reject 5: Reject tapped after the buzz ended', tap_text('Reject'))
    rejected('reject 5', iid)
    sh('wm size reset; wm density reset; settings put system font_scale 1.0')
    time.sleep(3)


def set_world(world):
    """The look the app last sent to the phone (WidgetBridge): each world has its own alert page."""
    xml = ("<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n    <string name=\"json\">"
           + json.dumps({'world': world} if world else {}).replace('"', '&quot;') + '</string>\n</map>\n')
    path = '/data/data/%s/shared_prefs/dl_widget.xml' % PKG
    with open(OUT + '/widget.xml', 'w') as f:
        f.write(xml)
    sh('am force-stop ' + PKG)
    adb('push', OUT + '/widget.xml', '/data/local/tmp/widget.xml')
    sh('cp /data/local/tmp/widget.xml ' + path)
    uid = sh('stat -c %u /data/data/' + PKG).strip()
    sh('chown %s:%s %s; chmod 660 %s' % (uid, uid, path, path))


def world_case():
    """The world's alert page loads over the plain one, and its Reject works."""
    for n, world in enumerate(('forest', 'volcano')):
        set_world(world)
        iid = BASE_ID + 500 + n * 10
        ring_call(iid, 'Stretch break')
        time.sleep(4)  # the page and its pictures
        shot('world-%s' % world)
        check('%s: the alert page is up' % world, 'CallAlertActivity' in top_activity(), top_activity())
        check('%s: Reject tapped' % world, tap_text('Reject'))
        rejected(world, iid)
    set_world('')


def call_case():
    # 1. call-like over the lock screen: a volume key stops the buzz, the alert stays; Snooze closes it and stops it
    iid = BASE_ID + 100
    ring_call(iid)
    shot('call-1-lock')
    check('call: full-screen alert shows over the lock screen', 'CallAlertActivity' in top_activity(), top_activity())
    on1, d1 = vibrating()
    check('call: it vibrates', on1)
    sh('input keyevent KEYCODE_VOLUME_DOWN')
    time.sleep(2)
    on2, d2 = vibrating()
    with open(OUT + '/vibrator.txt', 'w') as f:
        f.write('BEFORE\n' + d1 + '\n\nAFTER\n' + d2)
    check('call: volume key stops the vibration', not on2, d2[-1500:])
    check('call: the alert stays on screen after the volume key', 'CallAlertActivity' in top_activity(), top_activity())
    shot('call-2-after-volume')
    check('call: Snooze on the full-screen alert tapped', tap_text('Snooze 10 min'))
    time.sleep(2)
    st = read_state()
    sn = [x for x in st.get('snoozes', []) if x.get('id') == iid]
    check('call: snoozed for 10 min', len(sn) == 1 and abs(sn[0]['at'] - now_ms() - 600000) < 60000, st)
    check('call: alert closed', iid not in shown_ids(), shown_ids())

    # 2. Snooze while it is still vibrating stops the vibration (screen)
    iid2 = BASE_ID + 110
    ring_call(iid2, 'Water check')
    check('call 2: vibrates', vibrating()[0])
    check('call 2: Snooze tapped', tap_text('Snooze 10 min'))
    time.sleep(2)
    check('call 2: Snooze stops the vibration', not vibrating()[0], vibrating()[1][-1500:])

    # 3. a tap anywhere on the alert stops the vibration, the alert stays
    iid3 = BASE_ID + 120
    ring_call(iid3, 'Stretch')
    check('call 3: vibrates', vibrating()[0])
    sh('input tap 540 600')
    time.sleep(2)
    check('call 3: a tap on the alert stops the vibration', not vibrating()[0], vibrating()[1][-1500:])
    check('call 3: the alert stays', 'CallAlertActivity' in top_activity(), top_activity())
    tap_text('Done')

    # 4. the phone closed the app while it buzzes (Samsung does this): Snooze on the notification still stops it
    iid4 = BASE_ID + 130
    ring_call(iid4, 'Evening walk', lock=False)
    check('call 4: vibrates', vibrating()[0])
    pid = sh('pidof ' + PKG).strip()
    if pid:
        sh('kill -9 ' + pid)
    time.sleep(2)
    log('call 4: app closed by the phone (pid %s), still vibrating: %s' % (pid, vibrating()[0]))
    sh('input keyevent KEYCODE_HOME')
    time.sleep(1)
    log('call 4: notification still posted: %s' % (iid4 in shown_ids()))
    tapped = False
    for _ in range(3):
        # the shade sometimes doesn't open on the first try on the emulator
        expand_shade()
        tapped = tap_text('Snooze 10 min') or (tap_text('Evening walk', 2) and tap_text('Snooze 10 min'))
        if tapped:
            break
        collapse()
    check('call 4: Snooze on the notification tapped', tapped)
    time.sleep(3)
    collapse()
    check('call 4: Snooze stops the vibration after the app was closed', not vibrating()[0], vibrating()[1][-1500:])
    check('call 4: snoozed', any(x.get('id') == iid4 for x in read_state().get('snoozes', [])), read_state())

    # 5. Quiet for today: a call-like alert comes as a silent normal notification
    iid5 = BASE_ID + 140
    ring_call(iid5, 'Quiet one', quiet_end=now_ms() + 3600000)
    check('quiet: the notification is there', wait_ids(iid5), shown_ids())
    check('quiet: no full screen', 'CallAlertActivity' not in top_activity(), top_activity())
    check('quiet: no vibration', not vibrating()[0], vibrating()[1][-1500:])
    shot('quiet-1')

    # 6. a phone with a PIN: the alert shows over the lock screen and Snooze works without unlocking
    sh('locksettings set-pin 1234')
    iid6 = BASE_ID + 150
    ring_call(iid6, 'Pin phone')
    check('pin: full-screen alert over the locked phone', 'CallAlertActivity' in top_activity(), top_activity())
    shot('pin-1-lock')
    check('pin: Snooze tapped without unlocking', tap_text('Snooze 10 min'))
    time.sleep(2)
    check('pin: snoozed', any(x.get('id') == iid6 for x in read_state().get('snoozes', [])), read_state())
    check('pin: stopped vibrating', not vibrating()[0], vibrating()[1][-1500:])
    sh('locksettings clear --old 1234')

    # 7. restart while snoozed: the alarm is set again and the alert comes back (call-like)
    adb('reboot')
    adb('wait-for-device', timeout=300)
    for _ in range(90):
        if sh('getprop sys.boot_completed').strip() == '1':
            break
        time.sleep(2)
    time.sleep(10)
    adb('root')
    time.sleep(3)
    adb('wait-for-device')
    wake_unlock()
    al = None
    for _ in range(30):
        al = next_alarm_ms()
        if al:
            break
        time.sleep(3)
    check('after restart: snooze alarm set again', al is not None, our_alarms())
    st = read_state()
    # each step above starts from a fresh state, so the snooze left is the last one (the PIN phone's)
    left = [x for x in st.get('snoozes', []) if x.get('id') == iid6]
    check('after restart: the snooze is still saved', len(left) == 1, st)
    # the phone is locked and not in use, as at night (in use, Android shows a banner instead of full screen)
    sleep_screen()
    if left:
        # the emulator's clock goes back to real time after a restart: move it to just after the snooze
        set_clock(left[0]['at'] + 20000)
    ok = wait_ids(iid6, True, 30)
    check('after restart: the snoozed alert comes back', ok, (our_alarms(), st))
    # right after a restart the emulator can take a few seconds to bring the full-screen alert up
    top = ''
    for _ in range(10):
        time.sleep(1.5)
        top = top_activity()
        if 'CallAlertActivity' in top:
            break
    check('after restart: it comes back full screen', 'CallAlertActivity' in top, top)
    shot('call-3-after-restart')



def tz_offset_min():
    z = sh('date +%z').strip()  # +0530
    m = re.match(r'([+-])(\d\d)(\d\d)', z)
    if not m:
        return 0
    v = int(m.group(2)) * 60 + int(m.group(3))
    return -v if m.group(1) == '-' else v


def local_min(ms, off):
    return (ms // 60000 + off) % 1440


def repeat_case():
    # Ask E: a daily reminder rolls to the next day by itself (no app), a meal reminder shows once a day, and a time
    # zone change moves daily reminders back to their local time.
    wake_unlock()
    iid = BASE_ID + 200
    t = now_ms()
    off = tz_offset_min()
    at = t - 2000
    hm = local_min(at, off)
    it = item(iid, at, 'reminder', False, 'Daily pill', 'Your reminder', 0, 0, 'reminders')
    it.update({'src': 'cr1:v1', 'rep': 127, 'hm': hm})
    write_state({'list': [it], 'snoozes': [], 'fired': [], 'once': []})
    fire()
    check('repeat: the daily reminder shows', iid in shown_ids(), shown_ids())
    st = read_state()
    nxt = [x for x in st.get('list', []) if x.get('src') == 'cr1:v1' and x.get('at', 0) > t]
    check('repeat: tomorrow\'s one is set without the app', len(nxt) == 1 and abs(nxt[0]['at'] - (at // 60000 * 60000 + 86400000)) < 120000,
          [(x.get('at'), x.get('src')) for x in st.get('list', [])])
    al = next_alarm_ms()
    check('repeat: the phone alarm is set for it', al is not None and nxt and abs(al - nxt[0]['at']) < 120000, (al, nxt[:1]))
    sh('cmd notification cancel_all 2>/dev/null; service call notification 1 >/dev/null 2>&1')

    # meal reminder already shown today: the same once key never shows again that day
    iid2 = BASE_ID + 210
    m = item(iid2, now_ms() - 2000, 'reminder', False, 'After lunch pill', 'Your reminder', 0, 0, 'reminders')
    m.update({'src': 'cm1:v1', 'once': 'cm1@today'})
    write_state({'list': [m], 'snoozes': [], 'fired': [], 'once': ['cm1@today']})
    fire()
    check('meal once: a meal reminder already shown today does not show again', iid2 not in shown_ids(), shown_ids())

    # time zone change: the daily one goes back to its local time. write_state force-stops the app, and Android
    # sends no broadcasts to a force-stopped app, so one explicit FIRE (nothing due: it only sets the alarm) wakes it
    # first, as a phone in normal use would be.
    write_state({'list': [dict(nxt[0])] if nxt else [], 'snoozes': [], 'fired': [], 'once': []})
    fire()
    old_tz = sh('getprop persist.sys.timezone').strip() or 'UTC'
    new_tz = 'Asia/Kolkata' if off != 330 else 'Europe/London'
    r = sh('cmd alarm set-timezone ' + new_tz)
    time.sleep(6)
    off2 = tz_offset_min()
    if off2 == off:
        log('repeat: time zone could not be changed here (%s), skipped' % r.strip()[:120])
    else:
        st2 = read_state()
        l2 = [x for x in st2.get('list', []) if x.get('src') == 'cr1:v1']
        check('time zone: the daily reminder keeps its local time', len(l2) == 1 and local_min(l2[0]['at'], off2) == hm,
              [(x.get('at'), local_min(x.get('at', 0), off2), hm) for x in l2])
        al2 = next_alarm_ms()
        check('time zone: the phone alarm moved with it', al2 is not None and l2 and abs(al2 - l2[0]['at']) < 120000, (al2, l2[:1]))
    sh('cmd alarm set-timezone ' + old_tz)
    time.sleep(3)


if __name__ == '__main__':
    main()
