_TEMP_TOKENS = {}


def store_temp_token(user_id: str, token: str):
    print("🔐 Storing token for user_id:", user_id)
    _TEMP_TOKENS[user_id] = token


def get_temp_token(user_id: str):
    print("🔍 Fetching token for user_id:", user_id)
    print("📦 Current token store:", _TEMP_TOKENS)
    return _TEMP_TOKENS.get(user_id)


def delete_temp_token(user_id: str):
    _TEMP_TOKENS.pop(user_id, None)
