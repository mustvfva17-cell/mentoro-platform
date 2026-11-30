#!/usr/bin/env python3
"""One-off generator used to add the offline PWA files to each standalone logbook (General Surgery is the reference)."""
import json, os, re, shutil
V = "vercel-logbooks"
NAMES = {
 "anesthesia-icu": ("Anesthesia & Critical Care", "Mentoro Anesthesia"),
 "cardiology": ("Cardiology", "Mentoro Cardiology"),
 "neurology": ("Neurology", "Mentoro Neurology"),
 "ophthalmology": ("Ophthalmology", "Mentoro Ophthalmology"),
 "orthopedics": ("Orthopedics", "Mentoro Orthopedics"),
 "gastroenterology": ("Gastroenterology & Hepatology", "Mentoro Gastro"),
 "obgyn": ("Obstetrics & Gynecology", "Mentoro OB/GYN"),
 "ent": ("Ear, Nose & Throat", "Mentoro ENT"),
 "ophthalmology-student": ("Ophthalmology (student)", "Mentoro Eye"),
 "pediatrics": ("Pediatrics", "Mentoro Pediatrics"),
 "medical-oncology": ("Medical Oncology", "Mentoro Oncology"),
}
ref = f"{V}/general-surgery"
sw_tpl = open(f"{ref}/sw.js", encoding="utf-8").read()
reg = open(f"{ref}/pwa-register.js", encoding="utf-8").read()
for slug, (full, short) in NAMES.items():
    d = f"{V}/{slug}"
    os.makedirs(f"{d}/icons", exist_ok=True)
    for f in os.listdir(f"{ref}/icons"):
        shutil.copy(f"{ref}/icons/{f}", f"{d}/icons/{f}")
    m = json.load(open(f"{ref}/manifest.webmanifest"))
    m["name"] = f"MENTORO {full} Logbook"; m["short_name"] = short
    m["description"] = f"{full} training logbook that works offline."
    open(f"{d}/manifest.webmanifest", "w").write(json.dumps(m, indent=2, ensure_ascii=False) + "\n")
    open(f"{d}/pwa-register.js", "w").write(reg)
    html = open(f"{d}/index.html", encoding="utf-8").read()
    local = []
    for u in re.findall(r'(?:src|href)="(\./[^"#]+)"', html):
        local.append("/" + u[2:])
    shell = ["/", "/manifest.webmanifest", "/pwa-register.js"]
    shell += sorted(set(local) | {"/mentoro_logo.png"})
    if os.path.exists(f"{d}/content.json"): shell.append("/content.json")
    shell += ["/icons/icon-192.png", "/icons/apple-touch-icon.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png"]
    prefix = f"mentoro-{slug}-shell-"
    sw = sw_tpl.replace("Mentoro General Surgery service worker", f"Mentoro {full} service worker")
    sw = re.sub(r"const CACHE_VERSION = '[^']+';", f"const CACHE_VERSION = '{prefix}v1';", sw)
    sw = re.sub(r"const SHELL = \[.*?\];", "const SHELL = " + json.dumps(shell).replace('"', "'").replace("','", "', '") + ";", sw, flags=re.S)
    sw = sw.replace("key.startsWith('mentoro-surgery-shell-')", f"key.startsWith('{prefix}')")
    open(f"{d}/sw.js", "w").write(sw)
    if "manifest.webmanifest" not in html:
        tags = ('<link rel="manifest" href="/manifest.webmanifest">\n<link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png">\n'
                '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">\n<meta name="apple-mobile-web-app-capable" content="yes">\n'
                f'<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-title" content="{short}">\n')
        i = html.index("</head>"); html = html[:i] + tags + html[i:]
        j = html.rindex("</body>"); html = html[:j] + '<script src="/pwa-register.js" defer></script>\n' + html[j:]
        open(f"{d}/index.html", "w", encoding="utf-8").write(html)
    v = json.load(open(f"{d}/vercel.json")); r = json.load(open(f"{ref}/vercel.json"))
    v["headers"] = [h for h in v["headers"] if h["source"] == "/(.*)"] + [h for h in r["headers"] if h["source"] != "/(.*)"]
    open(f"{d}/vercel.json", "w").write(json.dumps(v, indent=2) + "\n")
    print(slug, shell)
