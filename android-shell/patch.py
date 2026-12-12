#!/usr/bin/env python3
"""Runs after `npx cap add android` for Daily Log Next.
Applies icons, splash, permissions, the sign-in return link (com.atharva.dailylog.next://) and version.
Phase 5 adds the widgets, alarms and bridges here (renamed to the new package)."""
import os, re, shutil, glob

root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
here = os.path.dirname(os.path.abspath(__file__))
app = os.path.join(root, 'android', 'app')
res = os.path.join(app, 'src', 'main', 'res')
ov = os.path.join(here, 'res-overrides')
SCHEME = 'com.atharva.dailylog.next'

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
m = open(mp, encoding='utf-8').read()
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
open(mp, 'w', encoding='utf-8').write(m)

# 4) version
gp = os.path.join(app, 'build.gradle')
g = open(gp, encoding='utf-8').read()
run = os.environ.get('GITHUB_RUN_NUMBER', '1')
g = re.sub(r'versionCode\s+\d+', 'versionCode ' + run, g)
g = re.sub(r'versionName\s+"[^"]*"', 'versionName "0.1.' + run + '"', g)
open(gp, 'w', encoding='utf-8').write(g)

# 5) safety: never build with the old app id
assert 'applicationId "com.atharva.dailylog.next"' in g, 'wrong application id'
print('patched OK, build', run)
