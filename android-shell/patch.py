#!/usr/bin/env python3
"""Runs after `npx cap add android` for Daily Log Next.
Applies icons, splash, permissions, the sign-in / widget return link (com.atharva.dailylog.next://),
the home-screen widgets, the water-plan alarms, the two phone plugins (WidgetBridge, Wp2Bridge) and the version.
Same steps as the old app's android-app/scripts/patch.py, renamed to the new app id (NATIVE.md sections 5 and 7).
Every step can run twice without adding anything twice."""
import os, re, shutil, glob

root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
here = os.path.dirname(os.path.abspath(__file__))
app = os.path.join(root, 'android', 'app')
res = os.path.join(app, 'src', 'main', 'res')
ov = os.path.join(here, 'res-overrides')
nat = os.path.join(here, 'native')
APP_ID = 'com.atharva.dailylog.next'
SCHEME = APP_ID
OLD_ID = 'com.atharva.dailylog'


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def write(p, t):
    with open(p, 'w', encoding='utf-8') as f:
        f.write(t)


# 0) safety first: this must be the new app. The Java classes use R without an import, so their package must
#    equal the Gradle namespace (`cap add` sets both from appId in capacitor.config.ts).
gp = os.path.join(app, 'build.gradle')
g = read(gp)
assert re.search(r'applicationId\s+"%s"' % re.escape(APP_ID), g), 'wrong application id (must be %s)' % APP_ID
assert re.search(r'namespace\s*=?\s*"%s"' % re.escape(APP_ID), g), 'wrong namespace (must be %s)' % APP_ID

# 1) icons + colours
for d in glob.glob(os.path.join(ov, 'mipmap-*')) + [os.path.join(ov, 'values')]:
    dst = os.path.join(res, os.path.basename(d)); os.makedirs(dst, exist_ok=True)
    for f in os.listdir(d): shutil.copy(os.path.join(d, f), os.path.join(dst, f))

# 2) splash
n = 0
for f in glob.glob(os.path.join(res, '**', 'splash.png'), recursive=True):
    shutil.copy(os.path.join(ov, 'splash_land.png' if 'land' in f else 'splash_port.png'), f); n += 1
print('splash files replaced:', n)

# 3) manifest: same permissions as the old app + the new app's own return link
mp = os.path.join(app, 'src', 'main', 'AndroidManifest.xml')
m = read(mp)
perms = ''.join('    <uses-permission android:name="android.permission.%s" />\n' % p for p in ['VIBRATE', 'CAMERA', 'RECORD_AUDIO', 'POST_NOTIFICATIONS', 'RECEIVE_BOOT_COMPLETED', 'ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'])
perms += '    <uses-feature android:name="android.hardware.camera" android:required="false" />\n'
perms += '    <uses-feature android:name="android.hardware.microphone" android:required="false" />\n'
if 'RECORD_AUDIO' not in m:
    m = m.replace('</manifest>', perms + '</manifest>')
flt = ('            <intent-filter>\n'
       '                <action android:name="android.intent.action.VIEW" />\n'
       '                <category android:name="android.intent.category.DEFAULT" />\n'
       '                <category android:name="android.intent.category.BROWSABLE" />\n'
       '                <data android:scheme="%s" android:host="auth" />\n'
       '                <data android:scheme="%s" android:host="go" />\n'
       '            </intent-filter>\n') % (SCHEME, SCHEME)
if 'android:scheme="%s"' % SCHEME not in m:
    i = m.index('</activity>'); m = m[:i] + flt + '        ' + m[i:]
write(mp, m)

# 3b) widgets, screenshot lock and the phone-side plugins (Java + layouts), receivers, exact alarms.
#     The Java goes to the package folder of the app id. Our MainActivity.java replaces the template's one:
#     it registers WidgetBridgePlugin and Wp2BridgePlugin before super.onCreate.
java_root = os.path.join(app, 'src', 'main', 'java')
jdst = os.path.join(java_root, *APP_ID.split('.'))
os.makedirs(jdst, exist_ok=True)
for f in sorted(os.listdir(os.path.join(nat, 'java'))):
    src = read(os.path.join(nat, 'java', f))
    assert src.startswith('package %s;' % APP_ID), f + ': wrong package'
    assert OLD_ID not in src.replace(APP_ID, ''), f + ': the old app id is still in the code'
    shutil.copy(os.path.join(nat, 'java', f), os.path.join(jdst, f))
mains = glob.glob(os.path.join(java_root, '**', 'MainActivity.java'), recursive=True)
assert mains == [os.path.join(jdst, 'MainActivity.java')], 'expected one MainActivity, in %s: %s' % (APP_ID, mains)
ma = read(mains[0])
assert 'registerPlugin(WidgetBridgePlugin.class)' in ma and 'registerPlugin(Wp2BridgePlugin.class)' in ma and 'registerPlugin(PhoneSetupPlugin.class)' in ma, 'MainActivity does not register the plugins'
for sub in ['layout', 'xml', 'drawable', 'values', 'values-night']:
    if not os.path.isdir(os.path.join(nat, 'res', sub)): continue
    d = os.path.join(res, sub); os.makedirs(d, exist_ok=True)
    for f in os.listdir(os.path.join(nat, 'res', sub)):
        shutil.copy(os.path.join(nat, 'res', sub, f), os.path.join(d, f))
# the call-like alert's own pages, with the few pictures they draw
alert_src = os.path.join(nat, 'alert')
alert_dst = os.path.join(app, 'src', 'main', 'assets', 'alert')
os.makedirs(alert_dst, exist_ok=True)
alert_html = read(os.path.join(alert_src, 'alert.html'))
shutil.copy(os.path.join(alert_src, 'alert.html'), alert_dst)
art = os.path.join(nat, '..', '..', 'src', 'assets', 'worlds')
for pic in sorted(set(re.findall(r'w[1-5]_[A-Za-z0-9_]+\.webp', alert_html))):
    world = {'w1': 'forest', 'w2': 'volcano', 'w3': 'himalaya', 'w4': 'ocean', 'w5': 'monsoon'}[pic[:2]]
    shutil.copy(os.path.join(art, world, pic), os.path.join(alert_dst, pic))
WIDGETS = [('WaterWidget', 'widget_water_info'), ('TimelineWidget', 'widget_timeline_info'), ('QuickWidget', 'widget_quick_info'),
           ('TodoWidget', 'widget_todo_info'), ('SnippetsWidget', 'widget_snippets_info'), ('NextSipWidget', 'widget_nextsip_info'),
           ('SignalsWidget', 'widget_signals_info'), ('UrineWidget', 'widget_urine_info'),
           ('TodayWidget', 'widget_today_info')]
m = read(mp)
if 'WaterWidget' not in m:
    recv = ''
    for cls, info in WIDGETS:
        recv += ('        <receiver android:name=".%s" android:exported="false">\n'
                 '            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>\n'
                 '            <meta-data android:name="android.appwidget.provider" android:resource="@xml/%s" />\n'
                 '        </receiver>\n') % (cls, info)
    # water-plan reminders: the alarm / snooze receiver, and the restart receiver (re-arms the saved plan)
    recv += ('        <receiver android:name=".WaterAlarmReceiver" android:exported="false" />\n'
             '        <receiver android:name=".WaterBootReceiver" android:exported="true">\n'
             '            <intent-filter>\n'
             '                <action android:name="android.intent.action.BOOT_COMPLETED" />\n'
             '                <action android:name="android.intent.action.QUICKBOOT_POWERON" />\n'
             '                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />\n'
             '                <action android:name="android.intent.action.TIME_SET" />\n'
             '                <action android:name="android.intent.action.TIMEZONE_CHANGED" />\n'
             '            </intent-filter>\n'
             '        </receiver>\n')
    m = m.replace('</application>', recv + '    </application>')
    m = m.replace('</manifest>', '    <uses-permission android:name="android.permission.USE_EXACT_ALARM" />\n    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />\n</manifest>')
    write(mp, m)

# 3b1) widgets added after the first ones (the block above runs only once): each one by itself
m = read(mp)
for cls, info in WIDGETS:
    if 'android:name=".%s"' % cls not in m:
        m = m.replace('</application>', ('        <receiver android:name=".%s" android:exported="false">\n'
                 '            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>\n'
                 '            <meta-data android:name="android.appwidget.provider" android:resource="@xml/%s" />\n'
                 '        </receiver>\n') % (cls, info) + '    </application>')
# call-like alerts: the full-screen alert page (over the lock screen) and its permission
if '".CallAlertActivity"' not in m:
    m = m.replace('</application>', ('        <activity android:name=".CallAlertActivity" android:exported="false" android:showWhenLocked="true"\n'
             '            android:turnScreenOn="true" android:excludeFromRecents="true" android:launchMode="singleTask"\n'
             '            android:taskAffinity="%s.alert" android:theme="@style/AppTheme.NoActionBar" />\n') % APP_ID + '    </application>')
if 'USE_FULL_SCREEN_INTENT' not in m:
    m = m.replace('</manifest>', '    <uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT" />\n</manifest>')
write(mp, m)

# 3b2) Phone setup: the "let it run in the background" question (reminders on a phone that saves battery hard)
m = read(mp)
if 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS' not in m:
    m = m.replace('</manifest>', '    <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />\n</manifest>')
    write(mp, m)

# 3b2) see the owner's other apps that send the same alerts (Android 11+ hides other apps unless listed here)
m = read(mp)
if '<queries>' not in m:
    q = ''.join('        <package android:name="%s" />\n' % p for p in ['com.atharva.dailylog', 'com.atharva.dailylog.next', 'com.daily.parn'])
    m = m.replace('<application', '<queries>\n' + q + '    </queries>\n    <application', 1)
    write(mp, m)

# 3c) the manifest must have everything (fail the build here, not with a widget silently missing on the phone)
m = read(mp)
for need in ['VIBRATE', 'RECORD_AUDIO', 'POST_NOTIFICATIONS', 'RECEIVE_BOOT_COMPLETED', 'USE_EXACT_ALARM', 'SCHEDULE_EXACT_ALARM', 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', 'USE_FULL_SCREEN_INTENT']:
    assert 'android.permission.%s"' % need in m, 'missing permission ' + need
for cls, info in WIDGETS:
    assert 'android:name=".%s"' % cls in m and '@xml/%s"' % info in m, 'missing widget ' + cls
    assert os.path.exists(os.path.join(res, 'xml', info + '.xml')), 'missing ' + info + '.xml'
assert '<queries>' in m and 'com.daily.parn' in m, 'missing package queries'
assert 'TIMEZONE_CHANGED' in m, 'missing time change actions'
assert '".WaterAlarmReceiver"' in m and '".WaterBootReceiver"' in m, 'missing alarm receivers'
assert '".CallAlertActivity"' in m and 'android:showWhenLocked="true"' in m, 'missing the call-like alert page'
assert 'android:scheme="%s" android:host="auth"' % SCHEME in m and 'android:scheme="%s" android:host="go"' % SCHEME in m, 'missing link'
# the sign-in return link must reach the running app (appUrlOpen), not start a second copy of it
act = re.search(r'<activity[^>]*android:name="\.?MainActivity"[^>]*>', m, re.S)
assert act and 'android:launchMode="singleTask"' in act.group(0), 'MainActivity must be launchMode singleTask'
assert 'android:scheme="%s"' % OLD_ID not in m, 'the old app link must not be claimed'

# 4) version
g = read(gp)
run = os.environ.get('GITHUB_RUN_NUMBER', '1')
g = re.sub(r'versionCode\s+\d+', 'versionCode ' + run, g)
g = re.sub(r'versionName\s+"[^"]*"', 'versionName "0.1.' + run + '"', g)
write(gp, g)

# 4b) the in-app updater plugin (@capgo/capacitor-updater) is built against newer AndroidX libraries that need
#     compileSdk 35 and Android 6+ (API 23). Raise those (targetSdk stays as it is). Never force its libraries to
#     older versions: that builds fine but crashes when the app opens.
vp = os.path.join(root, 'android', 'variables.gradle')
v = read(vp)
v = re.sub(r'minSdkVersion\s*=\s*\d+', 'minSdkVersion = 23', v)
v = re.sub(r'compileSdkVersion\s*=\s*\d+', 'compileSdkVersion = 35', v)
write(vp, v)
assert 'compileSdkVersion = 35' in v and 'minSdkVersion = 23' in v, 'sdk levels not set'
pp = os.path.join(root, 'android', 'gradle.properties')
p = read(pp)
if 'android.suppressUnsupportedCompileSdk' not in p:
    write(pp, p.rstrip('\n') + '\nandroid.suppressUnsupportedCompileSdk=35\n')
assert 'force \'androidx' not in read(gp), 'do not force androidx versions'

# 5) safety: never build with the old app id
assert 'applicationId "%s"' % APP_ID in g, 'wrong application id'
print('patched OK, build', run)
