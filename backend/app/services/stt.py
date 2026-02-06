import os
import httpx
from dotenv import load_dotenv

load_dotenv()

DEEPGRAM_API_KEY = os.getenv("DEEPGRAM_API_KEY")
DEEPGRAM_URL = "https://api.deepgram.com/v1/listen"


async def transcribe_audio(audio_data: bytes) -> str:
    """
    Send audio to Deepgram REST API and return transcribed text.
    """
    headers = {
        "Authorization": f"Token {DEEPGRAM_API_KEY}",
        "Content-Type": "audio/webm",  # Frontend will send webm format
    }
    
    params = {
        "model": "nova-2",
        "punctuate": "true",
        "language": "en",
    }
    
    async with httpx.AsyncClient() as client:
        response = await client.post(
            DEEPGRAM_URL,
            headers=headers,
            params=params,
            content=audio_data,
            timeout=30.0
        )
        
        if response.status_code != 200:
            print(f"Deepgram error: {response.status_code} - {response.text}")
            return ""
        
        result = response.json()
        
        # Extract transcript from response
        try:
            transcript = result["results"]["channels"][0]["alternatives"][0]["transcript"]
            return transcript.strip()
        except (KeyError, IndexError):
            return ""
