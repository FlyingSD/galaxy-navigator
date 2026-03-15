"""Check specific terms against Chitanka FTS5."""
import sqlite3
import sys
import io

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

DB_PATH = r'~\Desktop\Bulgarian-lpq\data\chitanka_chunks.db'
db = sqlite3.connect(DB_PATH)

queries = sys.argv[1:] if len(sys.argv) > 1 else [
    '"дебрисен диск"',
    '"отломъчен диск"',
    '"прахов диск"',
    '"пръстен от прах"',
    '"бързовъртяща"',
    '"бързо въртяща"',
    '"бързо въртене"',
    '"не е познат да"',
    '"не е известно да"',
    '"компаньон"',
    '"спътник звезда"',
    '"звезда спътник"',
    '"спектроскопска двойка"',
    '"свръхгигант"',
    '"ексцентрицитет"',
    '"елипсоидна"',
    '"орбитиращи"',
]

for q in queries:
    rows = db.execute(
        "SELECT file_id, substr(content, 1, 200) FROM chunks WHERE chunks MATCH ? LIMIT 2",
        (q,)
    ).fetchall()
    if rows:
        print(f"✓ {q} — {len(rows)} hit(s)")
        for fid, text in rows:
            print(f"    [{fid}] {text[:150]}")
    else:
        print(f"✗ {q} — NOT FOUND")
    print()

db.close()
