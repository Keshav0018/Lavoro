from dotenv import load_dotenv
import os

load_dotenv()

class Settings:
    # ---- JWT / Auth ----
    SECRET_KEY: str = os.getenv("SECRET_KEY")
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(
        os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", 60)
    )

    # ---- Groq API Keys (sequential fallback) ----
    # Primary: GROQ_API_KEY, then fallbacks: GROQ_API_KEY_1 through GROQ_API_KEY_4
    GROQ_API_KEYS: list[str] = []

    # ---- Groq model (llama-3.3-70b-versatile was retired by Groq) ----
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")

    def __init__(self):
        keys = []

        # Primary key first
        primary = os.getenv("GROQ_API_KEY")
        if primary:
            keys.append(primary)

        # Fallback keys _1 through _4
        for i in range(1, 5):
            key = os.getenv(f"GROQ_API_KEY_{i}")
            if key:
                keys.append(key)

        self.GROQ_API_KEYS = keys

    def validate(self):
        if not self.SECRET_KEY:
            raise RuntimeError("SECRET_KEY not set")
        if not self.GROQ_API_KEYS:
            raise RuntimeError(
                "No GROQ API keys set. "
                "Set GROQ_API_KEY (primary) and optionally GROQ_API_KEY_1 through GROQ_API_KEY_4"
            )

settings = Settings()
settings.validate()