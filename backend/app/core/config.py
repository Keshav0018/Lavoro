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

    # ---- Groq ----
    GROQ_API_KEY: str | None = os.getenv("GROQ_API_KEY")

    def validate(self):
        if not self.SECRET_KEY:
            raise RuntimeError("SECRET_KEY not set")
        if not self.GROQ_API_KEY:
            raise RuntimeError("GROQ_API_KEY not set")

settings = Settings()
settings.validate()