"""
Text-to-Speech Service using Deepgram API

Provides TTS functionality for the AI interview system.
"""

import os
import httpx
import logging
from typing import Optional
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)

# Deepgram Configuration
DEEPGRAM_API_KEY = os.getenv("DEEPGRAM_API_KEY", "")
DEEPGRAM_TTS_URL = "https://api.deepgram.com/v1/speak"

# Deepgram voice models
VOICE_MODELS = {
    "aura-asteria-en": "aura-asteria-en",  # Female - warm, professional
    "aura-luna-en": "aura-luna-en",        # Female - soft, friendly
    "aura-stella-en": "aura-stella-en",    # Female - clear, confident
    "aura-athena-en": "aura-athena-en",    # Female - calm, authoritative
    "aura-hera-en": "aura-hera-en",        # Female - warm, engaging
    "aura-orion-en": "aura-orion-en",      # Male - deep, professional
    "aura-arcas-en": "aura-arcas-en",      # Male - friendly, clear
    "aura-perseus-en": "aura-perseus-en",  # Male - confident, articulate
    "aura-angus-en": "aura-angus-en",      # Male - warm, conversational
    "aura-orpheus-en": "aura-orpheus-en",  # Male - smooth, professional
    "aura-helios-en": "aura-helios-en",    # Male - energetic, engaging
    "aura-zeus-en": "aura-zeus-en",        # Male - authoritative, commanding
}

DEFAULT_VOICE = "aura-2-vesta-en"


class TTSError(Exception):
    """Custom exception for TTS errors."""
    pass


async def text_to_speech(
    text: str,
    voice: str = DEFAULT_VOICE,
    encoding: str = "mp3",
    sample_rate: int = 24000,
) -> bytes:
    """
    Convert text to speech using Deepgram API.
    
    Args:
        text: The text to convert to speech
        voice: Voice model name (aura-asteria-en, aura-orion-en, etc.)
        encoding: Audio encoding format (mp3, linear16, alaw, mulaw, opus)
        sample_rate: Audio sample rate (8000, 16000, 24000, 48000)
    
    Returns:
        Audio bytes (mp3 format by default)
    
    Raises:
        TTSError: If TTS conversion fails
    """
    if not DEEPGRAM_API_KEY:
        raise TTSError("DEEPGRAM_API_KEY not configured")
    
    # Validate voice model
    voice_model = VOICE_MODELS.get(voice.lower(), DEFAULT_VOICE)
    
    # Build URL with query parameters - sample_rate not supported for mp3
    if encoding == "mp3":
        url = f"{DEEPGRAM_TTS_URL}?model={voice_model}&encoding={encoding}"
    else:
        url = f"{DEEPGRAM_TTS_URL}?model={voice_model}&encoding={encoding}&sample_rate={sample_rate}"
    
    headers = {
        "Authorization": f"Token {DEEPGRAM_API_KEY}",
        "Content-Type": "application/json",
    }
    
    payload = {
        "text": text
    }
    
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(url, headers=headers, json=payload)
            
            if response.status_code == 200:
                return response.content
            elif response.status_code == 401:
                raise TTSError("Invalid Deepgram API key")
            elif response.status_code == 400:
                raise TTSError("Invalid request parameters")
            else:
                error_msg = response.text[:200] if response.text else "Unknown error"
                raise TTSError(f"Deepgram API error ({response.status_code}): {error_msg}")
                
    except httpx.TimeoutException:
        raise TTSError("TTS request timed out")
    except httpx.RequestError as e:
        raise TTSError(f"TTS request failed: {str(e)}")


def text_to_speech_sync(
    text: str,
    voice: str = DEFAULT_VOICE,
    encoding: str = "mp3",
    sample_rate: int = 24000,
) -> bytes:
    """
    Synchronous version of text_to_speech.
    
    Uses httpx sync client for synchronous contexts.
    """
    print(f"[TTS Service] DEEPGRAM_API_KEY loaded: {bool(DEEPGRAM_API_KEY)}")
    print(f"[TTS Service] Key prefix: {DEEPGRAM_API_KEY[:10] if DEEPGRAM_API_KEY else 'NONE'}...")
    
    if not DEEPGRAM_API_KEY:
        print("[TTS Service] ERROR: DEEPGRAM_API_KEY not configured!")
        raise TTSError("DEEPGRAM_API_KEY not configured")
    
    # Validate voice model
    voice_model = VOICE_MODELS.get(voice.lower(), DEFAULT_VOICE)
    
    # Build URL with query parameters - sample_rate not supported for mp3
    if encoding == "mp3":
        url = f"{DEEPGRAM_TTS_URL}?model={voice_model}&encoding={encoding}"
    else:
        url = f"{DEEPGRAM_TTS_URL}?model={voice_model}&encoding={encoding}&sample_rate={sample_rate}"
    print(f"[TTS Service] URL: {url}")
    
    headers = {
        "Authorization": f"Token {DEEPGRAM_API_KEY}",
        "Content-Type": "application/json",
    }
    
    payload = {
        "text": text
    }
    
    try:
        with httpx.Client(timeout=30.0) as client:
            print(f"[TTS Service] Making request to Deepgram...")
            response = client.post(url, headers=headers, json=payload)
            print(f"[TTS Service] Response status: {response.status_code}")
            
            if response.status_code == 200:
                print(f"[TTS Service] Success! Received {len(response.content)} bytes")
                return response.content
            elif response.status_code == 401:
                print(f"[TTS Service] ERROR 401: Invalid API key")
                raise TTSError("Invalid Deepgram API key")
            elif response.status_code == 400:
                print(f"[TTS Service] ERROR 400: {response.text[:200]}")
                raise TTSError(f"Invalid request parameters: {response.text[:200]}")
            else:
                error_msg = response.text[:200] if response.text else "Unknown error"
                print(f"[TTS Service] ERROR {response.status_code}: {error_msg}")
                raise TTSError(f"Deepgram API error ({response.status_code}): {error_msg}")
                
    except httpx.TimeoutException:
        print("[TTS Service] ERROR: Request timed out")
        raise TTSError("TTS request timed out")
    except httpx.RequestError as e:
        print(f"[TTS Service] ERROR: Request failed - {str(e)}")
        raise TTSError(f"TTS request failed: {str(e)}")


# Fallback to browser TTS (returns empty bytes, frontend will use Web Speech API)
def get_fallback_response() -> bytes:
    """Return empty bytes to signal frontend should use browser TTS."""
    return b""
