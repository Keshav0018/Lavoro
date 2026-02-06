from fastapi import APIRouter, UploadFile, File
from app.services.stt import transcribe_audio

router = APIRouter()


@router.post("/stt")
async def speech_to_text(audio: UploadFile = File(...)):
    """
    Receive audio file and return transcribed text.
    """
    audio_data = await audio.read()
    
    transcript = await transcribe_audio(audio_data)
    print("Transcript: ", transcript)
    
    return {"text": transcript}
