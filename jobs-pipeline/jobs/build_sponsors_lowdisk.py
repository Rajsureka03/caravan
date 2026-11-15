"""Run build_sponsors.py on a nearly full disk: download one DOL LCA file at a time, read it, delete it.

DOL's LCA disclosure files are one quarter each (checked 2026-11-14: FY2025 Q4 holds only Jul-Sep 2025), so the last
two years = every quarter of the newest two fiscal years (~60-80 MB each). FY2026 files live under /media/. PERM (green card) files are skipped, so 'perm' counts are 0.
Writes sponsors.json + wages.json next to build_sponsors.py, exactly as build_sponsors.py does.
"""
import glob as _glob, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_sponsors as B

BASE = 'https://www.dol.gov'


def newest_urls():
    page = subprocess.run(['curl', '-sSL', '--max-time', '60', B.PAGE], check=True, capture_output=True).stdout.decode('utf-8', 'replace')
    fys = sorted({int(y) for y in re.findall(r'LCA_Disclosure_Data_FY(\d{4})_Q\d\.xlsx', page)})[-2:]
    urls = []
    for y in fys:
        for q in (1, 2, 3, 4):
            name = f'LCA_Disclosure_Data_FY{y}_Q{q}.xlsx'
            for u in (f'{BASE}/media/{name}', f'{BASE}/sites/dolgov/files/ETA/oflc/pdfs/{name}'):
                if subprocess.run(['curl', '-sSfIL', '--max-time', '60', u], capture_output=True).returncode == 0:
                    urls.append(u); break
    return urls


URLS = newest_urls()
PATHS = {os.path.join(HERE, os.path.basename(u)): u for u in URLS}
print('using', URLS, flush=True)
_rows = B.rows


def rows(path):
    u = PATHS.get(path)
    if u and not os.path.exists(path):
        print('downloading', u, flush=True)
        subprocess.run(['curl', '-sSfL', '--max-time', '1800', '-o', path + '.part', u], check=True)
        os.replace(path + '.part', path)
    try:
        yield from _rows(path)
    finally:
        if u and os.path.exists(path):
            os.remove(path)
            print('deleted', os.path.basename(path), flush=True)


B.rows = rows
B.glob.glob = lambda pat: sorted(PATHS) if 'LCA_Disclosure' in pat else []
B.main()
