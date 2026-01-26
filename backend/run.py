import os
from app.services.resume_parser import process_resume

RESUME_DIR = "uploads/resumes"

def run():
    for file_name in os.listdir(RESUME_DIR):
        file_path = os.path.join(RESUME_DIR, file_name)

        if not file_path.lower().endswith(".pdf"):
            continue

        print("\n" + "=" * 80)
        print(f"📄 Processing: {file_name}")
        print("=" * 80)

        parsed = process_resume(file_path)

        print(parsed)  # preview first 2000 chars
        print("\n" + "=" * 80)

if __name__ == "__main__":
    run()
