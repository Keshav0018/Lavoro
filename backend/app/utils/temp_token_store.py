_TEMP_TOKENS = {}



from app.models.github_oauth_token import GithubOAuthToken


def store_github_token(db, user_id: int, token: str):
    
    
    existing = db.query(GithubOAuthToken).filter_by(user_id=user_id).first()
    
    print("Storing GitHub token for user_id:", user_id)
 
    if existing:
        existing.access_token = token
    else:
        db.add(GithubOAuthToken(
            user_id=user_id,
            access_token=token,
        ))

    db.commit()

def get_github_token(db, user_id: int) -> str | None:
    
    
    record = db.query(GithubOAuthToken).filter_by(user_id=user_id).first()
    
    print("Retrieving GitHub token for user_id:", user_id)
    return record.access_token if record else None


def delete_temp_token(user_id: str):
    _TEMP_TOKENS.pop(user_id, None)
