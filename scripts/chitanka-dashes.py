"""Check how often em dashes are used in Chitanka scientific text."""
import sqlite3, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

db = sqlite3.connect(r'~\Desktop\Bulgarian-lpq\data\chitanka_chunks.db')

# Get scientific text chunks (file 23038 and 52724 which we found earlier)
rows = db.execute(
    "SELECT content FROM chunks WHERE file_id IN (23038, 52724) LIMIT 50"
).fetchall()

total_chars = 0
dash_count = 0
for r in rows:
    text = r[0]
    total_chars += len(text)
    dash_count += text.count('\u2014')  # em dash

print(f"Scientific text from Chitanka:")
print(f"  Total chars: {total_chars}")
print(f"  Em dashes: {dash_count}")
print(f"  Ratio: 1 dash per {total_chars // max(dash_count, 1)} chars")

# Compare: our translations
import json
trans = json.load(open(r'~\Desktop\Solar System\scripts\translations-cosmic.json', encoding='utf-8'))
our_chars = sum(len(v) for v in trans.values())
our_dashes = sum(v.count('\u2014') for v in trans.values())

print(f"\nOur translations:")
print(f"  Total chars: {our_chars}")
print(f"  Em dashes: {our_dashes}")
print(f"  Ratio: 1 dash per {our_chars // max(our_dashes, 1)} chars")

db.close()
