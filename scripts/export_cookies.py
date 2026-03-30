#!/usr/bin/env python3
"""
Export cookies YouTube depuis Chromium Flatpak vers un fichier Netscape
compatible yt-dlp. Sans déchiffrement keyring.
"""
import sys
import os
import browser_cookie3
import http.cookiejar as cookielib

CHROMIUM_COOKIE_FILE = '/home/lesoudeer/.var/app/org.chromium.Chromium/config/chromium/Default/Cookies'
OUTPUT = os.path.join(os.path.dirname(__file__), '..', 'cookies.txt')
OUTPUT = os.path.abspath(OUTPUT)

def export():
    try:
        cj = browser_cookie3.chromium(
            domain_name='.youtube.com',
            cookie_file=CHROMIUM_COOKIE_FILE,
        )
        cookies = list(cj)
        if not cookies:
            print('[cookies] Aucun cookie YouTube trouvé', file=sys.stderr)
            sys.exit(1)

        moz = cookielib.MozillaCookieJar(OUTPUT)
        for c in cookies:
            moz.set_cookie(c)
        moz.save(ignore_discard=True, ignore_expires=True)
        print(f'[cookies] {len(cookies)} cookies exportés → {OUTPUT}')
    except Exception as e:
        print(f'[cookies] Erreur: {e}', file=sys.stderr)
        sys.exit(1)

if __name__ == '__main__':
    export()
