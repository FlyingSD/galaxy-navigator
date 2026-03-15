"""Check Gaia-specific terms against Chitanka FTS5."""
import sqlite3, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

db = sqlite3.connect(r'~\Desktop\Bulgarian-lpq\data\chitanka_chunks.db')

queries = [
    '"пост-главна последователност"',
    '"напуснала главната последователност"',
    '"извън главната последователност"',
    '"изчерпала водорода"',
    '"обогатена със силиций"',
    '"обогатена с алфа"',
    '"алфа-елементи"',
    '"хромосферна активност"',
    '"звезден вятър"',
    '"прахов пръстен"',
    '"планетни мантии"',
    '"железни ядра"',
    '"скалисти планети"',
    '"формирана от първичен"',
    '"първичен газ"',
    '"изригвания"',
]

for q in queries:
    rows = db.execute(
        "SELECT file_id, substr(content, 1, 200) FROM chunks WHERE chunks MATCH ? LIMIT 2",
        (q,)
    ).fetchall()
    if rows:
        print(f"OK {q}")
        for fid, text in rows:
            print(f"   [{fid}] {text[:150]}")
    else:
        print(f"-- {q} — NOT FOUND")
    print()

db.close()
