def translate_text(text: str, language: str) -> str:
    if language == "ko":
        return f"[KO] {text}"
    if language == "en":
        return f"[EN] {text}"
    return f"[{language.upper()}] {text}"
