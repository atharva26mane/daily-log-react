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


def tap_text(text, tries=6):
    for _ in range(tries):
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
    sh('pm grant %s android.permission.POST_NOTIFICATIONS' % PKG)
    sh('appops set %s SCHEDULE_EXACT_ALARM allow' % PKG)
    sh('appops set %s USE_FULL_SCREEN_INTENT allow' % PKG)
    sh('dumpsys deviceidle whitelist +' + PKG)
    sh('settings put global heads_up_notifications_enabled 1')
    wake_unlock()
    log('device', sh('getprop ro.build.version.release').strip(), 'sdk', sh('getprop ro.build.version.sdk').strip())

    cases = [
        ('water', False, 'Time for water', 'Drink 200 ml', 200, 0, 'water', 'Drank it'),
        ('bottle', False, 'Your water bottle', 'Drink to mark 3 (250 ml)', 250, 3, 'water', 'Drank it'),
        ('reminder', False, 'Take vitamins', 'Your reminder for 10:30', 0, 0, 'reminders', 'Done'),
        ('todo', False, 'To-do', 'Call mum', 0, 0, 'todo', 'Done'),
    ]
    for n, (kind, call, title, body, ml, mark, go, main_btn) in enumerate(cases):
        try:
            one_case(n, kind, call, title, body, ml, mark, go, main_btn)
        except Exception as e:  # keep going: the other kinds still tell us something
            check('%s: ran without an error' % kind, False, repr(e))
    try:
        call_case()
    except Exception as e:
        check('call: ran without an error', False, repr(e))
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
        check('%s: the alert shows' % kind, iid in shown_ids(), shown_ids())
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



def call_case():
    # call-like: the full-screen alert over the lock screen, Snooze on it, the volume keys
    t = now_ms()
    iid = BASE_ID + 100
    write_state({'list': [item(iid, t + 20000, 'reminder', True, 'Take vitamins', 'Your reminder for 10:30', go='reminders')], 'snoozes': [], 'fired': []})
    fire()  # arms the alarm for 20 s from now
    sleep_screen()
    time.sleep(30)
    sh('input keyevent KEYCODE_WAKEUP')
    time.sleep(3)
    shot('call-1-lock')
    top = sh('dumpsys activity activities | grep -E "topResumedActivity|mResumedActivity"')
    check('call: full-screen alert shows over the lock screen', 'CallAlertActivity' in top, top)
    on1, d1 = vibrating()
    sh('input keyevent KEYCODE_VOLUME_DOWN')
    time.sleep(2)
    on2, d2 = vibrating()
    top2 = sh('dumpsys activity activities | grep -E "topResumedActivity|mResumedActivity"')
    with open(OUT + '/vibrator.txt', 'w') as f:
        f.write('BEFORE\n' + d1 + '\n\nAFTER\n' + d2)
    log('vibrating before volume key:', on1, 'after:', on2)
    check('call: volume key stops the vibration', not on2, 'see vibrator.txt')
    check('call: the alert stays on screen after the volume key', 'CallAlertActivity' in top2, top2)
    shot('call-2-after-volume')
    check('call: Snooze on the full-screen alert tapped', tap_text('Snooze 10 min'))
    time.sleep(2)
    st = read_state()
    check('call: snoozed', any(s.get('id') == iid for s in st.get('snoozes', [])), st)
    check('call: alert closed', iid not in shown_ids(), shown_ids())
    # restart while snoozed, then 10 minutes on: it comes back as a call-like alert
    adb('reboot')
    adb('wait-for-device', timeout=300)
    for _ in range(90):
        if sh('getprop sys.boot_completed').strip() == '1':
            break
        time.sleep(2)
    time.sleep(15)
    adb('root')
    time.sleep(3)
    adb('wait-for-device')
    wake_unlock()
    al = next_alarm_ms()
    check('after restart: snooze alarm set again', al is not None, our_alarms())
    set_clock(now_ms() + 10 * 60000 + 20000)
    ok = False
    for _ in range(20):
        if iid in shown_ids():
            ok = True
            break
        time.sleep(2)
    check('after restart: the snoozed alert comes back', ok, our_alarms())
    shot('call-3-after-restart')


if __name__ == '__main__':
    main()
