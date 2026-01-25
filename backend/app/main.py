from fastapi import FastAPI

app = FastAPI(
    title="Hiring Platform API",
    version="1.0.0"
)

@app.get("/")
def health():
    return {"status": "ok"}
